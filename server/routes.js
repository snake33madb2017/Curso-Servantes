'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const {
  hydrateQuestion,
  getLocalDateString,
  getYesterdayDateString,
  computeEffectiveStreak
} = require('./db');
const { TAREAS, DAILY_GOALS, SIMULACRO_CONFIG, XP_RULES } = require('./constants');
const { ensureVapidKeys, sendNotificationToProfile } = require('./push');
const { isStripeConfigured, createStripeCheckoutSession } = require('./stripe');
const { isCloudSyncEnabled, syncUserToCloud } = require('./cloud-sync');
const {
  hashPassword,
  verifyPassword,
  generateResetCode,
  hashResetCode,
  setUserSessionCookie,
  clearUserSessionCookie,
  getUserFromRequest,
  getAdminFromRequest,
  createRateLimiter,
  isTurnstileConfigured,
  verifyHumanSubmission
} = require('./security');
const { sendPasswordResetEmail, getMailerStatus } = require('./mailer');

const IMAGES_DIR = path.join(__dirname, '..', 'public', 'images', 'ccse');
const SUPPORTED_IMG_EXTS = new Set(['.svg', '.webp', '.png', '.jpg', '.jpeg']);

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function addDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function getProfileSummary(db, profileRow) {
  if (!profileRow) return null;
  const today = getLocalDateString();
  const todayActivity = db
    .prepare('SELECT questions_answered, correct_answers, xp_earned, goal_completed FROM daily_activity WHERE profile_id = ? AND activity_date = ?')
    .get(profileRow.id, today);

  const reviewCountRow = db
    .prepare(`
      SELECT COUNT(*) as c FROM user_question_progress
      WHERE profile_id = ? AND (is_failed = 1 OR (next_review_at IS NOT NULL AND next_review_at <= datetime('now')))
    `)
    .get(profileRow.id);

  const subCountRow = db
    .prepare('SELECT COUNT(*) as c FROM push_subscriptions WHERE profile_id = ?')
    .get(profileRow.id);

  const answeredToday = todayActivity ? todayActivity.questions_answered : 0;
  const goalQuestions = profileRow.daily_goal_questions || 10;

  return {
    id: profileRow.id,
    name: profileRow.name,
    avatar: profileRow.avatar,
    color: profileRow.color,
    daily_goal_questions: goalQuestions,
    xp: profileRow.xp,
    streak_current: computeEffectiveStreak(profileRow),
    streak_best: profileRow.streak_best,
    last_goal_completed_date: profileRow.last_goal_completed_date,
    notification_enabled: Boolean(profileRow.notification_enabled),
    notification_time: profileRow.notification_time || '17:30',
    exam_date: profileRow.exam_date || null,
    push_subscribed: (subCountRow ? subCountRow.c : 0) > 0,
    today: {
      date: today,
      questions_answered: answeredToday,
      correct_answers: todayActivity ? todayActivity.correct_answers : 0,
      xp_earned: todayActivity ? todayActivity.xp_earned : 0,
      goal_completed: Boolean(todayActivity && todayActivity.goal_completed === 1),
      progress_pct: Math.min(100, Math.round((answeredToday / goalQuestions) * 100))
    },
    review_due_count: reviewCountRow ? reviewCountRow.c : 0
  };
}

function recordAnswerInDb(db, profileId, { questionId, selectedIndex, isCorrect, answeredAt }) {
  const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);
  if (!profile) {
    throw new Error('Perfil no encontrado');
  }

  const question = db.prepare('SELECT id, respuesta_correcta FROM questions WHERE id = ?').get(questionId);
  if (!question) {
    throw new Error('Pregunta no encontrada');
  }

  const correct =
    typeof isCorrect === 'boolean'
      ? isCorrect
      : Number(selectedIndex) === Number(question.respuesta_correcta);

  const nowDate = answeredAt ? new Date(answeredAt) : new Date();
  const today = getLocalDateString(nowDate);
  const yesterday = getYesterdayDateString(nowDate);

  const existing = db
    .prepare('SELECT * FROM user_question_progress WHERE profile_id = ? AND question_id = ?')
    .get(profileId, questionId);

  let attempts = 1;
  let correctCount = correct ? 1 : 0;
  let wrongCount = correct ? 0 : 1;
  let consecutiveCorrect = correct ? 1 : 0;
  let easeFactor = 2.5;
  let intervalDays = 1;
  let isFailed = correct ? 0 : 1;

  if (existing) {
    attempts = existing.attempts + 1;
    correctCount = existing.correct_count + (correct ? 1 : 0);
    wrongCount = existing.wrong_count + (correct ? 0 : 1);

    if (correct) {
      consecutiveCorrect = existing.consecutive_correct + 1;
      easeFactor = Math.min(3.0, Number((existing.ease_factor + 0.1).toFixed(2)));
      if (consecutiveCorrect === 1) intervalDays = 1;
      else if (consecutiveCorrect === 2) intervalDays = 3;
      else intervalDays = Math.min(30, Math.round((existing.interval_days || 3) * easeFactor));

      // Gradúa un fallo después de 2 aciertos seguidos (o 1 si nunca estuvo fallada)
      isFailed = existing.is_failed === 1 && consecutiveCorrect < 2 ? 1 : 0;
    } else {
      consecutiveCorrect = 0;
      easeFactor = Math.max(1.3, Number((existing.ease_factor - 0.25).toFixed(2)));
      intervalDays = 0;
      isFailed = 1;
    }
  }

  const nextReviewAt = correct ? addDaysIso(intervalDays) : new Date().toISOString();

  db.prepare(`
    INSERT INTO user_question_progress (
      profile_id, question_id, attempts, correct_count, wrong_count,
      consecutive_correct, ease_factor, interval_days, next_review_at, last_answered_at, is_failed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?)
    ON CONFLICT(profile_id, question_id) DO UPDATE SET
      attempts = excluded.attempts,
      correct_count = excluded.correct_count,
      wrong_count = excluded.wrong_count,
      consecutive_correct = excluded.consecutive_correct,
      ease_factor = excluded.ease_factor,
      interval_days = excluded.interval_days,
      next_review_at = excluded.next_review_at,
      last_answered_at = datetime('now'),
      is_failed = excluded.is_failed
  `).run(
    profileId,
    questionId,
    attempts,
    correctCount,
    wrongCount,
    consecutiveCorrect,
    easeFactor,
    intervalDays,
    nextReviewAt,
    isFailed
  );

  // Actualizar actividad diaria y racha
  let xpAwarded = correct ? XP_RULES.correctAnswer : XP_RULES.wrongAnswer;

  const prevDaily = db
    .prepare('SELECT * FROM daily_activity WHERE profile_id = ? AND activity_date = ?')
    .get(profileId, today);

  const newQuestionsAnswered = (prevDaily ? prevDaily.questions_answered : 0) + 1;
  const newCorrectAnswers = (prevDaily ? prevDaily.correct_answers : 0) + (correct ? 1 : 0);
  const wasGoalCompleted = Boolean(prevDaily && prevDaily.goal_completed === 1);
  const isGoalCompletedNow = wasGoalCompleted || newQuestionsAnswered >= (profile.daily_goal_questions || 10);
  const goalJustCompleted = !wasGoalCompleted && isGoalCompletedNow;

  let newStreak = computeEffectiveStreak(profile);
  let newBestStreak = profile.streak_best || 0;
  let lastGoalDate = profile.last_goal_completed_date;

  if (goalJustCompleted) {
    xpAwarded += XP_RULES.dailyGoalBonus;
    if (profile.last_goal_completed_date === yesterday) {
      newStreak = (profile.streak_current || 0) + 1;
    } else if (profile.last_goal_completed_date === today) {
      newStreak = profile.streak_current || 1;
    } else {
      newStreak = 1;
    }
    newBestStreak = Math.max(newBestStreak, newStreak);
    lastGoalDate = today;
  }

  const newDailyXp = (prevDaily ? prevDaily.xp_earned : 0) + xpAwarded;

  db.prepare(`
    INSERT INTO daily_activity (profile_id, activity_date, questions_answered, correct_answers, xp_earned, goal_completed)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(profile_id, activity_date) DO UPDATE SET
      questions_answered = excluded.questions_answered,
      correct_answers = excluded.correct_answers,
      xp_earned = excluded.xp_earned,
      goal_completed = excluded.goal_completed
  `).run(profileId, today, newQuestionsAnswered, newCorrectAnswers, newDailyXp, isGoalCompletedNow ? 1 : 0);

  db.prepare(`
    UPDATE profiles
    SET xp = xp + ?,
        streak_current = ?,
        streak_best = ?,
        last_goal_completed_date = ?
    WHERE id = ?
  `).run(xpAwarded, newStreak, newBestStreak, lastGoalDate, profileId);

  const updatedProfile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);

  return {
    correct,
    xpAwarded,
    goalJustCompleted,
    profile: getProfileSummary(db, updatedProfile)
  };
}

const FREE_QUESTION_LIMIT = 5;
const PACK_PRICE_EUR = 14.99;

function formatUser(row, db = null) {
  if (!row) return null;
  const isPremium = Boolean(row.is_premium);
  const used = Number(row.preguntas_gratis_usadas || 0);
  let partner = null;
  if (db && row.partner_id) {
    const p = db
      .prepare('SELECT slug, firm_name, tagline, plan_type FROM partners WHERE id = ? AND is_active = 1')
      .get(row.partner_id);
    if (p) partner = p;
  }
  return {
    id: row.id,
    nombre: row.nombre,
    apellidos: row.apellidos,
    email: row.email,
    telefono: row.telefono,
    auth_provider: row.auth_provider || 'email',
    is_premium: isPremium,
    preguntas_gratis_usadas: used,
    free_limit: FREE_QUESTION_LIMIT,
    free_remaining: isPremium ? null : Math.max(0, FREE_QUESTION_LIMIT - used),
    partner_id: row.partner_id || null,
    partner,
    created_at: row.created_at
  };
}

function createApiRouter(db) {
  const router = express.Router();

  // Rate limiters estrictos por endpoint sensible (protección anti-bots y fuerza bruta)
  const registerLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 6,
    keyPrefix: 'auth-register',
    message: 'Demasiados intentos de registro desde esta IP. Inténtalo de nuevo en 15 minutos.'
  });
  const loginLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 12,
    keyPrefix: 'auth-login',
    message: 'Demasiados intentos de inicio de sesión. Espera unos minutos o recupera tu contraseña.'
  });
  const forgotLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 4,
    keyPrefix: 'auth-forgot',
    message: 'Has solicitado demasiados códigos de recuperación. Espera 15 minutos.'
  });
  const resetLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 8,
    keyPrefix: 'auth-reset',
    message: 'Demasiados intentos de restablecimiento. Espera unos minutos.'
  });
  const couponLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 6,
    keyPrefix: 'billing-coupon',
    message: 'Demasiados intentos de canje de cupones. Espera 15 minutos.'
  });
  const ticketLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyPrefix: 'support-ticket',
    message: 'Has enviado demasiadas incidencias en poco tiempo. Espera unos minutos.'
  });

  function resolveAuthenticatedUser(req) {
    const tokenPayload = getUserFromRequest(req);
    if (!tokenPayload || !tokenPayload.uid) return null;
    return db.prepare('SELECT * FROM users WHERE id = ?').get(tokenPayload.uid) || null;
  }

  function hasFullBankAccess(req) {
    if (getAdminFromRequest(req)) return true;
    const u = resolveAuthenticatedUser(req);
    return Boolean(u && u.is_premium === 1);
  }

  // Healthcheck
  router.get('/health', (_req, res) => {
    const questionCount = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
    const profileCount = db.prepare('SELECT COUNT(*) as c FROM profiles').get().c;
    res.json({
      status: 'ok',
      app: 'CCSE Studio',
      questions: questionCount,
      profiles: profileCount,
      timestamp: new Date().toISOString()
    });
  });

  // App config + metadata + VAPID public key + Turnstile public site key
  router.get('/config', (_req, res) => {
    const vapid = ensureVapidKeys();
    const totalQuestions = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
    res.json({
      tareas: TAREAS,
      dailyGoals: DAILY_GOALS,
      simulacro: SIMULACRO_CONFIG,
      xpRules: XP_RULES,
      totalQuestions,
      vapidPublicKey: vapid.publicKey,
      turnstileSiteKey: isTurnstileConfigured() ? process.env.TURNSTILE_SITE_KEY : null
    });
  });

  // Dynamic list of local educational visual assets for Service Worker offline precache
  router.get('/assets/images', (_req, res) => {
    try {
      if (!fs.existsSync(IMAGES_DIR)) {
        return res.json({ images: [] });
      }
      const files = fs
        .readdirSync(IMAGES_DIR)
        .filter((f) => SUPPORTED_IMG_EXTS.has(path.extname(f).toLowerCase()))
        .sort()
        .map((f) => `/images/ccse/${f}`);
      res.json({ images: files });
    } catch (err) {
      res.status(500).json({ error: 'No se pudieron listar los recursos visuales', detail: err.message });
    }
  });

  // Questions (banco completo de 300 solo para usuarios Pack Completo autenticados; muestra segura para invitados)
  router.get('/questions', (req, res) => {
    const tarea = req.query.tarea ? Number(req.query.tarea) : null;
    const fullAccess = hasFullBankAccess(req);
    let rows;

    if (fullAccess) {
      if (tarea && tarea >= 1 && tarea <= 5) {
        rows = db.prepare('SELECT * FROM questions WHERE tarea = ? ORDER BY id ASC').all(tarea);
      } else {
        rows = db.prepare('SELECT * FROM questions ORDER BY tarea ASC, id ASC').all();
      }
      return res.json({
        total: rows.length,
        fullAccess: true,
        questions: rows.map(hydrateQuestion)
      });
    }

    // Protección anti-scraping: sin Pack Completo solo entregamos una muestra equilibrada (12 preguntas)
    if (tarea && tarea >= 1 && tarea <= 5) {
      rows = db.prepare('SELECT * FROM questions WHERE tarea = ? ORDER BY id ASC LIMIT 5').all(tarea);
    } else {
      const sample = [];
      for (let t = 1; t <= 5; t++) {
        const take = t === 1 || t === 5 ? 3 : 2;
        sample.push(...db.prepare('SELECT * FROM questions WHERE tarea = ? ORDER BY id ASC LIMIT ?').all(t, take));
      }
      rows = sample;
    }

    res.json({
      total: rows.length,
      fullAccess: false,
      previewOnly: true,
      questions: rows.map(hydrateQuestion)
    });
  });

  // Smart question selector for Quick / Tarea / Review / Simulacro
  router.get('/questions/session', (req, res) => {
    const mode = String(req.query.mode || 'quick');
    const profileId = Number(req.query.profileId || 1);
    const tarea = req.query.tarea ? Number(req.query.tarea) : null;
    const fullAccess = hasFullBankAccess(req);

    if (mode === 'simulacro' && !fullAccess) {
      return res.status(402).json({
        error: 'El Simulacro Completo de 25 preguntas forma parte del Pack Completo.',
        paywallRequired: true
      });
    }

    const maxAllowed = fullAccess ? 50 : 10;
    const requestedCount = Math.min(maxAllowed, Math.max(1, Number(req.query.count || 10)));

    const allRows = db.prepare('SELECT * FROM questions ORDER BY id ASC').all();
    if (allRows.length === 0) {
      return res.status(404).json({ error: 'No hay preguntas cargadas en la base de datos.' });
    }

    const progressRows = db
      .prepare('SELECT * FROM user_question_progress WHERE profile_id = ?')
      .all(profileId);
    const progressMap = new Map(progressRows.map((p) => [p.question_id, p]));
    const nowIso = new Date().toISOString();

    let selected = [];

    if (mode === 'simulacro') {
      const byTarea = { 1: [], 2: [], 3: [], 4: [], 5: [] };
      allRows.forEach((r) => byTarea[r.tarea]?.push(r));

      const chosenIds = new Set();
      // Intentar respetar los pesos oficiales del Instituto Cervantes (10/3/2/3/7)
      for (const t of TAREAS) {
        const pool = shuffle(byTarea[t.id] || []);
        const take = pool.slice(0, t.pesoSimulacro);
        take.forEach((q) => {
          selected.push(q);
          chosenIds.add(q.id);
        });
      }

      // Si el banco aún es de muestra (ej. 25 preguntas = 5 por tarea), completar hasta 25 sin repetir
      if (selected.length < SIMULACRO_CONFIG.totalQuestions) {
        const remainingPool = shuffle(allRows.filter((r) => !chosenIds.has(r.id)));
        const needed = SIMULACRO_CONFIG.totalQuestions - selected.length;
        selected.push(...remainingPool.slice(0, needed));
      }

      selected = shuffle(selected).slice(0, SIMULACRO_CONFIG.totalQuestions);
    } else if (mode === 'review') {
      const failed = [];
      const due = [];

      for (const row of allRows) {
        const p = progressMap.get(row.id);
        if (!p) continue;
        if (p.is_failed === 1) failed.push(row);
        else if (p.next_review_at && p.next_review_at <= nowIso) due.push(row);
      }

      selected = [...shuffle(failed), ...shuffle(due)].slice(0, requestedCount);
    } else if (mode === 'tarea' && tarea >= 1 && tarea <= 5) {
      const tareaRows = allRows.filter((r) => r.tarea === tarea);
      const failed = [];
      const unseen = [];
      const seen = [];

      for (const row of tareaRows) {
        const p = progressMap.get(row.id);
        if (!p) unseen.push(row);
        else if (p.is_failed === 1) failed.push(row);
        else seen.push(row);
      }

      selected = [...shuffle(failed), ...shuffle(unseen), ...shuffle(seen)].slice(0, requestedCount);
    } else {
      // Modo "quick" (Lección de 3 minutos): mezcla inteligente de fallos/repaso + nuevas + refuerzo
      const failedOrDue = [];
      const unseen = [];
      const practiced = [];

      for (const row of allRows) {
        const p = progressMap.get(row.id);
        if (!p) {
          unseen.push(row);
        } else if (p.is_failed === 1 || (p.next_review_at && p.next_review_at <= nowIso)) {
          failedOrDue.push(row);
        } else {
          practiced.push(row);
        }
      }

      const targetReview = Math.min(failedOrDue.length, Math.ceil(requestedCount * 0.4));
      const targetNew = Math.min(unseen.length, Math.ceil(requestedCount * 0.45));

      const chosen = [
        ...shuffle(failedOrDue).slice(0, targetReview),
        ...shuffle(unseen).slice(0, targetNew)
      ];
      const chosenIds = new Set(chosen.map((q) => q.id));

      if (chosen.length < requestedCount) {
        const rest = shuffle(
          [...failedOrDue, ...unseen, ...practiced].filter((q) => !chosenIds.has(q.id))
        );
        chosen.push(...rest.slice(0, requestedCount - chosen.length));
      }

      selected = shuffle(chosen).slice(0, requestedCount);
    }

    res.json({
      mode,
      tarea,
      count: selected.length,
      questions: selected.map((row) => {
        const p = progressMap.get(row.id);
        return {
          ...hydrateQuestion(row),
          isReviewItem: Boolean(p && p.is_failed === 1)
        };
      })
    });
  });

  // ================= PROFILES (AISLADOS POR VISITANTE / CUENTA) =================
  router.get('/profiles', (req, res) => {
    const ownerKey = String(req.query.ownerKey || '').trim().slice(0, 80) || null;
    const userId = req.query.userId ? Number(req.query.userId) : null;

    let rows = [];
    if (userId && ownerKey) {
      rows = db
        .prepare('SELECT * FROM profiles WHERE user_id = ? OR owner_key = ? ORDER BY id ASC')
        .all(userId, ownerKey);
    } else if (userId) {
      rows = db.prepare('SELECT * FROM profiles WHERE user_id = ? ORDER BY id ASC').all(userId);
    } else if (ownerKey) {
      rows = db.prepare('SELECT * FROM profiles WHERE owner_key = ? ORDER BY id ASC').all(ownerKey);
    } else {
      rows = db.prepare('SELECT * FROM profiles ORDER BY id ASC').all();
    }

    // Si es un visitante o cuenta nueva sin perfil todavía, crearle 1 perfil limpio propio (sin usuarios demo)
    if (rows.length === 0 && (ownerKey || userId)) {
      let defaultName = 'Invitado';
      if (userId) {
        const u = db.prepare('SELECT nombre FROM users WHERE id = ?').get(userId);
        if (u && u.nombre) defaultName = u.nombre;
      }
      const info = db
        .prepare(`
          INSERT INTO profiles (name, avatar, color, daily_goal_questions, notification_time, owner_key, user_id)
          VALUES (?, 'user', '#1B365D', 10, '17:30', ?, ?)
        `)
        .run(defaultName, ownerKey, userId);
      const created = db.prepare('SELECT * FROM profiles WHERE id = ?').get(info.lastInsertRowid);
      rows = [created];
    }

    res.json({ profiles: rows.map((r) => getProfileSummary(db, r)) });
  });

  router.post('/profiles', (req, res) => {
    const name = String(req.body.name || '').trim();
    const avatar = String(req.body.avatar || 'user').trim().slice(0, 16);
    const color = String(req.body.color || '#1B365D').trim();
    const dailyGoal = Number(req.body.daily_goal_questions || 10);
    const notificationTime = String(req.body.notification_time || '17:30').trim();
    const ownerKey = req.body.owner_key ? String(req.body.owner_key).trim().slice(0, 80) : null;
    const userId = req.body.user_id ? Number(req.body.user_id) : null;

    if (name.length < 1 || name.length > 32) {
      return res.status(400).json({ error: 'El nombre debe tener entre 1 y 32 caracteres.' });
    }

    const result = db
      .prepare(`
        INSERT INTO profiles (name, avatar, color, daily_goal_questions, notification_time, owner_key, user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(name, avatar, color, [10, 20, 30].includes(dailyGoal) ? dailyGoal : 10, notificationTime, ownerKey, userId);

    const created = db.prepare('SELECT * FROM profiles WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ profile: getProfileSummary(db, created) });
  });

  router.put('/profiles/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Perfil no encontrado.' });

    const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
    const avatar = req.body.avatar !== undefined ? String(req.body.avatar).trim().slice(0, 8) : existing.avatar;
    const color = req.body.color !== undefined ? String(req.body.color).trim() : existing.color;
    const dailyGoal =
      req.body.daily_goal_questions !== undefined
        ? Math.max(5, Math.min(100, Number(req.body.daily_goal_questions)))
        : existing.daily_goal_questions;
    const notificationEnabled =
      req.body.notification_enabled !== undefined
        ? req.body.notification_enabled ? 1 : 0
        : existing.notification_enabled;
    const notificationTime =
      req.body.notification_time !== undefined
        ? String(req.body.notification_time).trim()
        : existing.notification_time;
    const examDate =
      req.body.exam_date !== undefined
        ? req.body.exam_date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.exam_date).trim())
          ? String(req.body.exam_date).trim()
          : null
        : existing.exam_date;

    if (name.length < 1 || name.length > 32) {
      return res.status(400).json({ error: 'El nombre debe tener entre 1 y 32 caracteres.' });
    }

    db.prepare(`
      UPDATE profiles
      SET name = ?, avatar = ?, color = ?, daily_goal_questions = ?, notification_enabled = ?, notification_time = ?, exam_date = ?
      WHERE id = ?
    `).run(name, avatar, color, dailyGoal, notificationEnabled, notificationTime, examDate, id);

    const updated = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id);
    res.json({ profile: getProfileSummary(db, updated) });
  });

  router.delete('/profiles/:id', (req, res) => {
    const id = Number(req.params.id);
    const target = db.prepare('SELECT id, owner_key, user_id FROM profiles WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ error: 'Perfil no encontrado.' });

    let siblingCount = 1;
    if (target.user_id || target.owner_key) {
      siblingCount = db
        .prepare('SELECT COUNT(*) as c FROM profiles WHERE (user_id IS NOT NULL AND user_id = ?) OR (owner_key IS NOT NULL AND owner_key = ?)')
        .get(target.user_id || -1, target.owner_key || '__none__').c;
    } else {
      siblingCount = db.prepare('SELECT COUNT(*) as c FROM profiles').get().c;
    }

    if (siblingCount <= 1) {
      return res.status(400).json({ error: 'Debe quedar al menos un perfil activo en tu dispositivo.' });
    }
    db.prepare('DELETE FROM profiles WHERE id = ?').run(id);
    res.json({ deleted: true, id });
  });

  // ================= DASHBOARD & STATS =================
  router.get('/profiles/:id/dashboard', (req, res) => {
    const profileId = Number(req.params.id);
    const profileRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);
    if (!profileRow) return res.status(404).json({ error: 'Perfil no encontrado.' });

    const profile = getProfileSummary(db, profileRow);

    // Estadísticas por cada una de las 5 tareas oficiales
    const tareaStatsRows = db
      .prepare(`
        SELECT
          q.tarea,
          COUNT(q.id) as total_questions,
          COUNT(p.question_id) as seen_questions,
          SUM(CASE WHEN p.correct_count > 0 AND p.is_failed = 0 THEN 1 ELSE 0 END) as mastered_questions,
          COALESCE(SUM(p.attempts), 0) as total_attempts,
          COALESCE(SUM(p.correct_count), 0) as total_correct,
          SUM(CASE WHEN p.is_failed = 1 THEN 1 ELSE 0 END) as failed_questions
        FROM questions q
        LEFT JOIN user_question_progress p
          ON p.question_id = q.id AND p.profile_id = ?
        GROUP BY q.tarea
        ORDER BY q.tarea ASC
      `)
      .all(profileId);

    const statsByTareaId = new Map(tareaStatsRows.map((r) => [r.tarea, r]));

    const tareas = TAREAS.map((t) => {
      const s = statsByTareaId.get(t.id) || {
        total_questions: 0,
        seen_questions: 0,
        mastered_questions: 0,
        total_attempts: 0,
        total_correct: 0,
        failed_questions: 0
      };
      const masteryPct =
        s.total_questions > 0 ? Math.round((s.mastered_questions / s.total_questions) * 100) : 0;
      const accuracyPct =
        s.total_attempts > 0 ? Math.round((s.total_correct / s.total_attempts) * 100) : null;
      const level = Math.min(5, Math.floor(masteryPct / 20));

      return {
        ...t,
        total_questions: s.total_questions,
        seen_questions: s.seen_questions,
        mastered_questions: s.mastered_questions,
        failed_questions: s.failed_questions || 0,
        mastery_pct: masteryPct,
        accuracy_pct: accuracyPct,
        level
      };
    });

    // Diagnóstico del área más débil
    const weakestTarea = [...tareas]
      .filter((t) => t.total_questions > 0)
      .sort((a, b) => {
        if (a.failed_questions !== b.failed_questions) return b.failed_questions - a.failed_questions;
        if (a.mastery_pct !== b.mastery_pct) return a.mastery_pct - b.mastery_pct;
        return (a.accuracy_pct ?? 0) - (b.accuracy_pct ?? 0);
      })[0] || null;

    // Evolución últimos 7 días
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getLocalDateString(d);
      const row = db
        .prepare('SELECT questions_answered, correct_answers, xp_earned, goal_completed FROM daily_activity WHERE profile_id = ? AND activity_date = ?')
        .get(profileId, dateStr);
      const weekday = d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
      last7Days.push({
        date: dateStr,
        label: weekday.charAt(0).toUpperCase() + weekday.slice(1),
        questions_answered: row ? row.questions_answered : 0,
        correct_answers: row ? row.correct_answers : 0,
        accuracy_pct:
          row && row.questions_answered > 0
            ? Math.round((row.correct_answers / row.questions_answered) * 100)
            : 0,
        xp_earned: row ? row.xp_earned : 0,
        goal_completed: Boolean(row && row.goal_completed === 1)
      });
    }

    // Simulacros recientes
    const recentSimulacros = db
      .prepare(`
        SELECT id, total_questions, correct_answers, passed, duration_seconds, xp_earned, breakdown_json, completed_at
        FROM study_sessions
        WHERE profile_id = ? AND mode = 'simulacro'
        ORDER BY completed_at DESC
        LIMIT 8
      `)
      .all(profileId)
      .map((s) => ({
        ...s,
        passed: Boolean(s.passed),
        breakdown: s.breakdown_json ? JSON.parse(s.breakdown_json) : null
      }));

    // Progreso global del banco + Predictor APTO ponderado (10/3/2/3/7)
    const totalBank = tareas.reduce((acc, t) => acc + t.total_questions, 0);
    const totalMastered = tareas.reduce((acc, t) => acc + t.mastered_questions, 0);
    const totalAttemptsRow = db
      .prepare('SELECT COALESCE(SUM(attempts), 0) as a, COALESCE(SUM(correct_count), 0) as c FROM user_question_progress WHERE profile_id = ?')
      .get(profileId);

    // Calcular nota estimada sobre 25 ponderada por los pesos oficiales del examen CCSE
    let weightedExpected = 0;
    let totalSeen = 0;
    for (const t of tareas) {
      totalSeen += t.seen_questions;
      const seenRatio = t.total_questions > 0 ? t.seen_questions / t.total_questions : 0;
      const accRate = t.accuracy_pct !== null ? t.accuracy_pct / 100 : 0.34;
      // Mezcla realista: precisión demostrada en preguntas vistas + probabilidad base (33%) en no vistas
      const effectiveProb = accRate * Math.min(1, seenRatio * 1.6 + 0.15) + 0.34 * Math.max(0, 1 - (seenRatio * 1.6 + 0.15));
      weightedExpected += t.pesoSimulacro * effectiveProb;
    }

    const estimatedScore = totalAttemptsRow.a === 0 ? 0 : Math.min(25, Math.max(0, Math.round(weightedExpected)));
    const passProbability =
      totalAttemptsRow.a === 0
        ? 0
        : Math.min(99, Math.max(5, Math.round(100 / (1 + Math.exp(-(weightedExpected - 14.5) * 0.55)))));

    let predStatus = 'inicio';
    if (totalAttemptsRow.a > 0) {
      if (estimatedScore >= 17) predStatus = 'apto';
      else if (estimatedScore >= 14) predStatus = 'cerca';
      else predStatus = 'riesgo';
    }

    let daysRemaining = null;
    let recommendedDailyPace = null;
    if (profile.exam_date) {
      const todayMs = new Date(`${getLocalDateString()}T00:00:00`).getTime();
      const targetMs = new Date(`${profile.exam_date}T00:00:00`).getTime();
      daysRemaining = Math.ceil((targetMs - todayMs) / (1000 * 60 * 60 * 24));
      const remainingQuestions = Math.max(0, totalBank - totalMastered);
      if (daysRemaining > 0) {
        recommendedDailyPace = Math.max(10, Math.min(40, Math.ceil((remainingQuestions * 1.3) / daysRemaining)));
      }
    }

    let recommendation = 'Completa tu primera sesión de 3 minutos para calcular tu proyección oficial sobre 25.';
    if (totalAttemptsRow.a > 0) {
      if (predStatus === 'apto') {
        recommendation = weakestTarea
          ? `Proyección sólida de APTO (~${estimatedScore}/25). Refuerza ${weakestTarea.codigo} (${weakestTarea.nombreCorto}) para superar el 90% de seguridad.`
          : `Proyección sólida de APTO (~${estimatedScore}/25). Mantén tu ritmo diario hasta el examen.`;
      } else if (predStatus === 'cerca') {
        recommendation = weakestTarea
          ? `Estás muy cerca del mínimo oficial (15/25). Practica ${weakestTarea.codigo} para asegurar el APTO.`
          : 'Estás muy cerca del aprobado. Haz un repaso inteligente hoy.';
      } else {
        recommendation = weakestTarea
          ? `Aún necesitas consolidar el temario (~${estimatedScore}/25). Empieza reforzando ${weakestTarea.codigo} (${weakestTarea.nombreCorto}).`
          : 'Continúa practicando a diario para subir tu nota proyectada por encima de 15/25.';
      }
    }

    res.json({
      profile,
      summary: {
        total_questions: totalBank,
        seen_questions: totalSeen,
        mastered_questions: totalMastered,
        overall_mastery_pct: totalBank > 0 ? Math.round((totalMastered / totalBank) * 100) : 0,
        global_accuracy_pct:
          totalAttemptsRow.a > 0 ? Math.round((totalAttemptsRow.c / totalAttemptsRow.a) * 100) : 0,
        total_attempts: totalAttemptsRow.a
      },
      predictor: {
        estimated_score: estimatedScore,
        passing_score: SIMULACRO_CONFIG.passingScore,
        pass_probability: passProbability,
        status: predStatus,
        recommendation,
        exam_date: profile.exam_date,
        days_remaining: daysRemaining,
        recommended_daily_pace: recommendedDailyPace
      },
      tareas,
      weakestTarea,
      last7Days,
      recentSimulacros
    });
  });

  // ================= RECORD ANSWERS & OFFLINE SYNC =================
  router.post('/profiles/:id/answer', (req, res) => {
    try {
      const profileId = Number(req.params.id);
      const result = recordAnswerInDb(db, profileId, {
        questionId: Number(req.body.questionId),
        selectedIndex: req.body.selectedIndex,
        isCorrect: req.body.isCorrect,
        answeredAt: req.body.answeredAt
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Sincronización en lote de respuestas realizadas en modo offline (IndexedDB)
  router.post('/profiles/:id/sync', (req, res) => {
    const profileId = Number(req.params.id);
    const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
    const sessions = Array.isArray(req.body.sessions) ? req.body.sessions : [];

    try {
      const tx = db.transaction(() => {
        let syncedAnswers = 0;
        for (const a of answers) {
          recordAnswerInDb(db, profileId, {
            questionId: Number(a.questionId),
            selectedIndex: a.selectedIndex,
            isCorrect: a.isCorrect,
            answeredAt: a.answeredAt
          });
          syncedAnswers++;
        }

        let syncedSessions = 0;
        const insertSess = db.prepare(`
          INSERT INTO study_sessions (profile_id, mode, tarea_filter, total_questions, correct_answers, passed, duration_seconds, xp_earned, breakdown_json, completed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
        `);

        for (const s of sessions) {
          insertSess.run(
            profileId,
            s.mode || 'quick',
            s.tareaFilter || null,
            Number(s.totalQuestions || 0),
            Number(s.correctAnswers || 0),
            s.passed === undefined || s.passed === null ? null : s.passed ? 1 : 0,
            Number(s.durationSeconds || 0),
            Number(s.xpEarned || 0),
            s.breakdown ? JSON.stringify(s.breakdown) : null,
            s.completedAt || null
          );
          syncedSessions++;
        }

        return { syncedAnswers, syncedSessions };
      });

      const outcome = tx();
      const updatedProfile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);
      res.json({
        ...outcome,
        profile: getProfileSummary(db, updatedProfile)
      });
    } catch (err) {
      res.status(400).json({ error: 'Error sincronizando datos offline', detail: err.message });
    }
  });

  // Guardar sesión finalizada (incluyendo simulacro completo con desglose)
  router.post('/profiles/:id/sessions', (req, res) => {
    const profileId = Number(req.params.id);
    const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);
    if (!profile) return res.status(404).json({ error: 'Perfil no encontrado.' });

    const mode = String(req.body.mode || 'quick');
    const tareaFilter = req.body.tareaFilter ? Number(req.body.tareaFilter) : null;
    const totalQuestions = Number(req.body.totalQuestions || 0);
    const correctAnswers = Number(req.body.correctAnswers || 0);
    const durationSeconds = Number(req.body.durationSeconds || 0);
    const breakdown = req.body.breakdown || null;
    const answers = Array.isArray(req.body.answers) ? req.body.answers : [];

    const passed =
      mode === 'simulacro' ? correctAnswers >= SIMULACRO_CONFIG.passingScore : null;

    let bonusXp = XP_RULES.sessionBonus;
    if (mode === 'simulacro' && passed) {
      bonusXp += XP_RULES.simulacroPassBonus;
    }

    const tx = db.transaction(() => {
      let goalJustCompleted = false;
      // Si se envían las respuestas al finalizar (ej. Simulacro), registrarlas en progreso y actividad
      for (const a of answers) {
        const r = recordAnswerInDb(db, profileId, {
          questionId: Number(a.questionId),
          selectedIndex: a.selectedIndex,
          isCorrect: a.isCorrect
        });
        if (r.goalJustCompleted) goalJustCompleted = true;
      }

      db.prepare('UPDATE profiles SET xp = xp + ? WHERE id = ?').run(bonusXp, profileId);

      const info = db
        .prepare(`
          INSERT INTO study_sessions (
            profile_id, mode, tarea_filter, total_questions, correct_answers,
            passed, duration_seconds, xp_earned, breakdown_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          profileId,
          mode,
          tareaFilter,
          totalQuestions,
          correctAnswers,
          passed === null ? null : passed ? 1 : 0,
          durationSeconds,
          bonusXp,
          breakdown ? JSON.stringify(breakdown) : null
        );

      return { sessionId: info.lastInsertRowid, bonusXp, passed, goalJustCompleted };
    });

    const outcome = tx();
    const updatedProfile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);

    res.status(201).json({
      ...outcome,
      profile: getProfileSummary(db, updatedProfile)
    });
  });

  // ================= WEB PUSH NOTIFICATIONS =================
  router.get('/push/vapid-public-key', (_req, res) => {
    const keys = ensureVapidKeys();
    res.json({ publicKey: keys.publicKey });
  });

  router.post('/push/subscribe', (req, res) => {
    const profileId = Number(req.body.profileId || 1);
    const subscription = req.body.subscription;

    if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      return res.status(400).json({ error: 'Suscripción push inválida o incompleta.' });
    }

    db.prepare(`
      INSERT INTO push_subscriptions (profile_id, endpoint, p256dh, auth, user_agent)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET
        profile_id = excluded.profile_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent
    `).run(
      profileId,
      subscription.endpoint,
      subscription.keys.p256dh,
      subscription.keys.auth,
      req.headers['user-agent'] || ''
    );

    db.prepare('UPDATE profiles SET notification_enabled = 1 WHERE id = ?').run(profileId);
    const updated = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);

    res.status(201).json({
      subscribed: true,
      profile: getProfileSummary(db, updated)
    });
  });

  router.post('/push/unsubscribe', (req, res) => {
    const endpoint = req.body.endpoint;
    const profileId = req.body.profileId ? Number(req.body.profileId) : null;

    if (endpoint) {
      db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
    } else if (profileId) {
      db.prepare('DELETE FROM push_subscriptions WHERE profile_id = ?').run(profileId);
    }

    if (profileId) {
      const remaining = db
        .prepare('SELECT COUNT(*) as c FROM push_subscriptions WHERE profile_id = ?')
        .get(profileId).c;
      if (remaining === 0) {
        db.prepare('UPDATE profiles SET notification_enabled = 0 WHERE id = ?').run(profileId);
      }
    }

    res.json({ unsubscribed: true });
  });

  router.put('/profiles/:id/notifications', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Perfil no encontrado.' });

    const enabled = req.body.notification_enabled !== undefined ? (req.body.notification_enabled ? 1 : 0) : existing.notification_enabled;
    const time = req.body.notification_time ? String(req.body.notification_time).trim() : existing.notification_time;

    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(time)) {
      return res.status(400).json({ error: 'Formato de hora inválido. Usa HH:MM (ej. 17:30).' });
    }

    db.prepare('UPDATE profiles SET notification_enabled = ?, notification_time = ? WHERE id = ?')
      .run(enabled, time, id);

    const updated = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id);
    res.json({ profile: getProfileSummary(db, updated) });
  });

  router.post('/push/test', async (req, res) => {
    const profileId = Number(req.body.profileId || 1);
    const profile = db.prepare('SELECT * FROM profiles WHERE id = ?').get(profileId);
    if (!profile) return res.status(404).json({ error: 'Perfil no encontrado.' });

    const streak = computeEffectiveStreak(profile);
    const result = await sendNotificationToProfile(db, profileId, {
      title: `Notificación de prueba · CCSE Studio`,
      body:
        streak > 0
          ? `Configuración correcta, ${profile.name}. Recordatorio programado a las ${profile.notification_time} (racha actual: ${streak} días).`
          : `Configuración correcta, ${profile.name}. Te avisaremos a las ${profile.notification_time} solo si aún no completaste tu meta diaria.`,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `ccse-test-${Date.now()}`,
      data: {
        url: '/?launch=quick',
        profileId
      }
    });

    if (result.total === 0) {
      return res.status(400).json({
        error: 'Este perfil aún no tiene una suscripción push activa en este navegador. Pulsa primero "Activar notificaciones push".'
      });
    }

    res.json({
      ok: result.sent > 0,
      ...result
    });
  });

  // ================= AUTENTICACIÓN SEGURA (COOKIE HTTP-ONLY), PAYWALL Y SOPORTE =================
  router.get('/auth/me', (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ authenticated: false, user: null });
    }
    res.json({ authenticated: true, user: formatUser(user, db) });
  });

  router.post('/auth/logout', (req, res) => {
    clearUserSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Protegido contra enumeración IDOR: solo el propietario autenticado (o admin) puede leer su ficha
  router.get('/auth/user/:id', (req, res) => {
    const id = Number(req.params.id);
    const admin = getAdminFromRequest(req);
    const currentUser = resolveAuthenticatedUser(req);
    if (!admin && (!currentUser || currentUser.id !== id)) {
      return res.status(401).json({ error: 'Sesión requerida para consultar esta cuenta.' });
    }
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Usuario no encontrado.' });
    res.json({ user: formatUser(row) });
  });

  router.post('/auth/register', registerLimiter, async (req, res) => {
    const human = await verifyHumanSubmission(req);
    if (!human.ok) return res.status(human.status).json({ error: human.error });
    const nombre = String(req.body.nombre || '').trim();
    const apellidos = String(req.body.apellidos || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const telefono = String(req.body.telefono || '').trim();
    const password = String(req.body.password || '');
    const rawProvider = String(req.body.auth_provider || 'email').trim().toLowerCase();
    const authProvider = ['google', 'apple', 'email'].includes(rawProvider) ? rawProvider : 'email';
    const guestUsed = Math.max(0, Math.min(FREE_QUESTION_LIMIT, Number(req.body.preguntas_gratis_usadas || 0)));
    const ownerKey = req.body.ownerKey ? String(req.body.ownerKey).trim().slice(0, 80) : null;
    const activeProfileId = req.body.activeProfileId ? Number(req.body.activeProfileId) : null;

    if (nombre.length < 2 || nombre.length > 60) {
      return res.status(400).json({ error: 'Introduce un nombre válido (mínimo 2 caracteres).' });
    }
    if (apellidos.length < 1 || apellidos.length > 80) {
      return res.status(400).json({ error: 'Introduce tus apellidos.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Introduce un correo electrónico válido.' });
    }
    if (telefono.replace(/\D/g, '').length < 6 || telefono.length > 26) {
      return res.status(400).json({ error: 'Introduce un número de teléfono válido (al menos 6 dígitos).' });
    }
    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({ error: 'Crea una contraseña de al menos 6 caracteres para proteger tu cuenta.' });
    }

    function linkProfileToUser(userRow) {
      // Si el visitante tenía un perfil activo anónimo ("Invitado"), renombrarlo con su nombre real y vincularlo
      if (activeProfileId) {
        const p = db.prepare('SELECT * FROM profiles WHERE id = ?').get(activeProfileId);
        if (p && (!p.user_id || p.user_id === userRow.id)) {
          const nextName = p.name === 'Invitado' ? userRow.nombre.slice(0, 32) : p.name;
          db.prepare('UPDATE profiles SET name = ?, user_id = ?, owner_key = COALESCE(owner_key, ?) WHERE id = ?')
            .run(nextName, userRow.id, ownerKey, p.id);
          return p.id;
        }
      }
      const existingProf = db.prepare('SELECT id FROM profiles WHERE user_id = ? ORDER BY id ASC').get(userRow.id);
      if (existingProf) return existingProf.id;

      const info = db
        .prepare(`
          INSERT INTO profiles (name, avatar, color, daily_goal_questions, notification_time, owner_key, user_id)
          VALUES (?, 'user', '#1B365D', 10, '17:30', ?, ?)
        `)
        .run(userRow.nombre.slice(0, 32), ownerKey, userRow.id);
      return info.lastInsertRowid;
    }

    const passwordHash = hashPassword(password);
    const partnerSlug = String(req.body.partnerSlug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    const partnerCode = String(req.body.partnerCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const partnerRow = partnerSlug
      ? db.prepare('SELECT id, plan_type, coupon_code FROM partners WHERE slug = ? AND is_active = 1').get(partnerSlug)
      : null;
    const partnerId = partnerRow ? partnerRow.id : null;

    function tryAutoRedeemPartnerSeat(userRow) {
      if (!userRow || userRow.is_premium === 1) return userRow;
      if (!partnerCode) return userRow;
      const coupon = db.prepare('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1').get(partnerCode);
      if (!coupon) return userRow;
      if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) return userRow;
      if (coupon.current_uses >= coupon.max_uses) return userRow;

      const tx = db.transaction(() => {
        db.prepare('UPDATE promo_codes SET current_uses = current_uses + 1 WHERE id = ?').run(coupon.id);
        if (coupon.partner_id) {
          db.prepare('UPDATE users SET is_premium = 1, partner_id = COALESCE(partner_id, ?) WHERE id = ?')
            .run(coupon.partner_id, userRow.id);
          db.prepare('UPDATE partners SET used_seats = used_seats + 1 WHERE id = ?').run(coupon.partner_id);
        } else {
          db.prepare('UPDATE users SET is_premium = 1 WHERE id = ?').run(userRow.id);
        }
      });
      tx();
      return db.prepare('SELECT * FROM users WHERE id = ?').get(userRow.id);
    }

    const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (existing) {
      // Si la cuenta ya tiene contraseña, protegerla frente a suplantaciones
      if (existing.password_hash) {
        return res.status(409).json({
          error: 'Ya existe una cuenta con ese correo. Inicia sesión con tu contraseña o pulsa «¿Olvidaste tu contraseña?».',
          alreadyExists: true
        });
      }
      // Migración limpia de cuenta antigua sin contraseña
      const mergedUsed = Math.max(existing.preguntas_gratis_usadas || 0, guestUsed);
      db.prepare(`
        UPDATE users
        SET nombre = ?, apellidos = ?, telefono = ?, auth_provider = ?, preguntas_gratis_usadas = ?, password_hash = ?, partner_id = COALESCE(partner_id, ?), last_login_at = datetime('now')
        WHERE id = ?
      `).run(nombre, apellidos, telefono, authProvider, mergedUsed, passwordHash, partnerId, existing.id);
      let updated = db.prepare('SELECT * FROM users WHERE id = ?').get(existing.id);
      updated = tryAutoRedeemPartnerSeat(updated);
      const linkedProfileId = linkProfileToUser(updated);
      syncUserToCloud(updated);
      setUserSessionCookie(req, res, updated);
      return res.json({ user: formatUser(updated, db), profileId: linkedProfileId, existing: true });
    }

    const info = db
      .prepare(`
        INSERT INTO users (nombre, apellidos, email, telefono, auth_provider, is_premium, preguntas_gratis_usadas, password_hash, partner_id, last_login_at)
        VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, datetime('now'))
      `)
      .run(nombre, apellidos, email, telefono, authProvider, guestUsed, passwordHash, partnerId);

    let created = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    created = tryAutoRedeemPartnerSeat(created);
    const linkedProfileId = linkProfileToUser(created);
    syncUserToCloud(created);
    setUserSessionCookie(req, res, created);
    res.status(201).json({ user: formatUser(created, db), profileId: linkedProfileId, existing: false });
  });

  router.post('/auth/login', loginLimiter, (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const ownerKey = req.body.ownerKey ? String(req.body.ownerKey).trim().slice(0, 80) : null;
    const partnerCode = String(req.body.partnerCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Introduce un correo electrónico válido.' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Introduce tu contraseña.' });
    }
    let row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!row) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    if (!row.password_hash) {
      return res.status(409).json({
        error: 'Tu cuenta aún no tiene contraseña asignada. Usa «¿Olvidaste tu contraseña?» para crear una ahora.',
        needsPasswordReset: true
      });
    }
    if (!verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(row.id);

    // Si entra con enlace de despacho (?code=...) y aún no tenía Pack Completo, activarle su plaza automáticamente
    if (row.is_premium !== 1 && partnerCode) {
      const coupon = db.prepare('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1').get(partnerCode);
      if (
        coupon &&
        coupon.current_uses < coupon.max_uses &&
        (!coupon.expires_at || new Date(coupon.expires_at).getTime() >= Date.now())
      ) {
        const tx = db.transaction(() => {
          db.prepare('UPDATE promo_codes SET current_uses = current_uses + 1 WHERE id = ?').run(coupon.id);
          if (coupon.partner_id) {
            db.prepare('UPDATE users SET is_premium = 1, partner_id = COALESCE(partner_id, ?) WHERE id = ?')
              .run(coupon.partner_id, row.id);
            db.prepare('UPDATE partners SET used_seats = used_seats + 1 WHERE id = ?').run(coupon.partner_id);
          } else {
            db.prepare('UPDATE users SET is_premium = 1 WHERE id = ?').run(row.id);
          }
        });
        tx();
        row = db.prepare('SELECT * FROM users WHERE id = ?').get(row.id);
        syncUserToCloud(row);
      }
    }

    let prof = db.prepare('SELECT id FROM profiles WHERE user_id = ? ORDER BY id ASC').get(row.id);
    if (!prof) {
      const created = db
        .prepare(`
          INSERT INTO profiles (name, avatar, color, daily_goal_questions, notification_time, owner_key, user_id)
          VALUES (?, 'user', '#1B365D', 10, '17:30', ?, ?)
        `)
        .run(row.nombre.slice(0, 32), ownerKey, row.id);
      prof = { id: created.lastInsertRowid };
    } else if (ownerKey) {
      db.prepare('UPDATE profiles SET owner_key = COALESCE(owner_key, ?) WHERE id = ?').run(ownerKey, prof.id);
    }

    setUserSessionCookie(req, res, row);
    res.json({ user: formatUser(row, db), profileId: prof.id });
  });

  // Recuperación automática de contraseña por correo (código temporal de 6 dígitos)
  router.post('/auth/forgot-password', forgotLimiter, async (req, res) => {
    const human = await verifyHumanSubmission(req);
    if (!human.ok) return res.status(human.status).json({ error: human.error });
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Introduce un correo electrónico válido.' });
    }

    const mailerStatus = getMailerStatus();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

    if (user) {
      const code = generateResetCode();
      const codeHash = hashResetCode(code);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

      // Invalidar códigos previos sin usar del mismo usuario
      db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL").run(user.id);
      db.prepare(`
        INSERT INTO password_resets (user_id, code_hash, expires_at, created_by)
        VALUES (?, ?, ?, 'self')
      `).run(user.id, codeHash, expiresAt);

      const origin = `${req.protocol}://${req.get('host')}`;
      const resetUrl = `${origin}/app?resetEmail=${encodeURIComponent(email)}&resetCode=${encodeURIComponent(code)}`;
      await sendPasswordResetEmail({
        to: email,
        nombre: user.nombre,
        code,
        resetUrl,
        expiresLabel: '15 minutos'
      });
    }

    res.json({
      ok: true,
      emailConfigured: mailerStatus.configured,
      message: mailerStatus.configured
        ? 'Si el correo está registrado, hemos enviado un código temporal de 6 dígitos a tu bandeja de entrada (revisa también Spam).'
        : 'Solicitud registrada. Si no recibes el correo automático, solicita un código de recuperación a soporte técnico.'
    });
  });

  router.post('/auth/reset-password', resetLimiter, (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').replace(/\s+/g, '');
    const newPassword = String(req.body.newPassword || '');
    const ownerKey = req.body.ownerKey ? String(req.body.ownerKey).trim().slice(0, 80) : null;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Introduce un correo electrónico válido.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Introduce el código temporal de 6 dígitos.' });
    }
    if (newPassword.length < 6 || newPassword.length > 100) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) {
      return res.status(400).json({ error: 'Código inválido o caducado.' });
    }

    const codeHash = hashResetCode(code);
    const resetRow = db
      .prepare(`
        SELECT * FROM password_resets
        WHERE user_id = ? AND code_hash = ? AND used_at IS NULL
        ORDER BY id DESC LIMIT 1
      `)
      .get(user.id, codeHash);

    if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'El código es incorrecto o ha caducado. Solicita uno nuevo.' });
    }

    const newHash = hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash = ?, last_login_at = datetime('now') WHERE id = ?").run(newHash, user.id);
    db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?").run(resetRow.id);

    let prof = db.prepare('SELECT id FROM profiles WHERE user_id = ? ORDER BY id ASC').get(user.id);
    if (!prof) {
      const created = db
        .prepare(`
          INSERT INTO profiles (name, avatar, color, daily_goal_questions, notification_time, owner_key, user_id)
          VALUES (?, 'user', '#1B365D', 10, '17:30', ?, ?)
        `)
        .run(user.nombre.slice(0, 32), ownerKey, user.id);
      prof = { id: created.lastInsertRowid };
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    setUserSessionCookie(req, res, updated);
    res.json({ ok: true, user: formatUser(updated, db), profileId: prof.id });
  });

  // Endpoint preparado para OAuth real (Google / Apple) cuando se configuren credenciales en producción
  router.get('/auth/oauth/:provider', (req, res) => {
    const provider = String(req.params.provider || '').toLowerCase();
    if (!['google', 'apple'].includes(provider)) {
      return res.status(400).json({ error: 'Proveedor OAuth no soportado.' });
    }
    const configured =
      provider === 'google'
        ? Boolean(process.env.GOOGLE_CLIENT_ID)
        : Boolean(process.env.APPLE_CLIENT_ID);
    res.json({
      provider,
      oauthReady: true,
      configured,
      mode: configured ? 'redirect' : 'minimal_capture'
    });
  });

  router.post('/auth/consume-question', (req, res) => {
    const row = resolveAuthenticatedUser(req);
    if (!row) {
      return res.status(401).json({ error: 'Sesión de usuario requerida.' });
    }
    if (row.is_premium === 1) {
      return res.json({ allowed: true, paywall_required: false, user: formatUser(row) });
    }

    const nextCount = (row.preguntas_gratis_usadas || 0) + 1;
    db.prepare('UPDATE users SET preguntas_gratis_usadas = ? WHERE id = ?').run(nextCount, row.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(row.id);

    res.json({
      allowed: nextCount <= FREE_QUESTION_LIMIT,
      paywall_required: nextCount >= FREE_QUESTION_LIMIT,
      user: formatUser(updated)
    });
  });

  // Pasarela de pago real (Stripe Checkout API o Payment Link) + resumen del Pack Completo 14,99 €
  router.post('/billing/checkout', async (req, res) => {
    const user = resolveAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Inicia sesión en tu cuenta antes de iniciar el pago.' });
    }

    if (isStripeConfigured()) {
      try {
        const origin = `${req.protocol}://${req.get('host')}`;
        const session = await createStripeCheckoutSession({ user, origin });
        return res.json({
          gatewayConfigured: true,
          provider: 'stripe_checkout',
          checkoutUrl: session.url,
          sessionId: session.id,
          priceEur: PACK_PRICE_EUR
        });
      } catch (err) {
        return res.status(502).json({ error: `No se pudo iniciar Stripe Checkout: ${err.message}` });
      }
    }

    const paymentLink = process.env.STRIPE_PAYMENT_LINK || process.env.PAYMENT_GATEWAY_URL || null;
    if (paymentLink) {
      const separator = paymentLink.includes('?') ? '&' : '?';
      const checkoutUrl = user
        ? `${paymentLink}${separator}prefilled_email=${encodeURIComponent(user.email)}&client_reference_id=${user.id}`
        : paymentLink;
      return res.json({
        gatewayConfigured: true,
        provider: 'payment_link',
        checkoutUrl,
        priceEur: PACK_PRICE_EUR
      });
    }

    res.json({
      gatewayConfigured: false,
      checkoutUrl: null,
      cloudPersistence: isCloudSyncEnabled(),
      priceEur: PACK_PRICE_EUR,
      product: 'CCSE Studio — Pack Completo (Pago único, sin mensualidades)',
      message: 'Pasarela Stripe pendiente de activar en el servidor. Configura STRIPE_SECRET_KEY o STRIPE_PAYMENT_LINK en Render.'
    });
  });

  // Bloqueado permanentemente en producción (eliminado el antiguo atajo de prueba)
  router.post('/billing/unlock-test', (_req, res) => {
    return res.status(403).json({
      error: 'El desbloqueo de pruebas está desactivado. Completa el pago o introduce un código promocional autorizado.'
    });
  });

  // Canje seguro de códigos promocionales creados por el administrador en /admin
  router.post('/billing/redeem-coupon', couponLimiter, (req, res) => {
    const user = resolveAuthenticatedUser(req);
    const code = String(req.body.code || '').trim().toUpperCase();

    if (!user) {
      return res.status(401).json({ error: 'Inicia sesión o regístrate antes de aplicar un código promocional.' });
    }
    if (code.length < 4 || code.length > 32) {
      return res.status(400).json({ error: 'Introduce un código promocional válido.' });
    }

    if (user.is_premium === 1) {
      return res.json({ unlocked: true, user: formatUser(user), message: 'Tu cuenta ya dispone del Pack Completo.' });
    }

    const coupon = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(code);
    if (!coupon || coupon.is_active !== 1) {
      return res.status(400).json({ error: 'Código promocional inválido o desactivado.' });
    }
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Este código promocional ha caducado.' });
    }
    if (coupon.current_uses >= coupon.max_uses) {
      return res.status(400).json({ error: 'Este código promocional ha alcanzado su límite de usos.' });
    }

    const redeemTx = db.transaction(() => {
      db.prepare('UPDATE promo_codes SET current_uses = current_uses + 1 WHERE id = ?').run(coupon.id);
      if (coupon.partner_id) {
        db.prepare('UPDATE users SET is_premium = 1, partner_id = COALESCE(partner_id, ?) WHERE id = ?')
          .run(coupon.partner_id, user.id);
        db.prepare('UPDATE partners SET used_seats = used_seats + 1 WHERE id = ?').run(coupon.partner_id);
      } else {
        db.prepare('UPDATE users SET is_premium = 1 WHERE id = ?').run(user.id);
      }
    });
    redeemTx();

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    syncUserToCloud(updated);

    res.json({
      unlocked: true,
      couponCode: coupon.code,
      user: formatUser(updated, db)
    });
  });

  // ================= CO-BRANDING B2B & SOLICITUDES DE DESPACHOS (/partners) =================
  router.get('/partners/:slug', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!slug) return res.status(400).json({ error: 'Slug inválido.' });
    const row = db
      .prepare('SELECT slug, firm_name, tagline, plan_type, coupon_code, is_active FROM partners WHERE slug = ? AND is_active = 1')
      .get(slug);
    if (!row) return res.status(404).json({ error: 'Despacho partner no encontrado o inactivo.' });
    res.json({
      partner: {
        slug: row.slug,
        firm_name: row.firm_name,
        tagline: row.tagline,
        plan_type: row.plan_type,
        has_coupon: Boolean(row.coupon_code)
      }
    });
  });

  const partnerLeadLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyPrefix: 'partner-lead',
    message: 'Demasiadas solicitudes enviadas. Inténtalo de nuevo en unos minutos.'
  });

  router.post('/partners/apply', partnerLeadLimiter, async (req, res) => {
    const human = await verifyHumanSubmission(req);
    if (!human.ok) return res.status(human.status).json({ error: human.error });

    const firmName = String(req.body.firm_name || '').trim().slice(0, 120);
    const contactName = String(req.body.contact_name || '').trim().slice(0, 90);
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120);
    const phone = String(req.body.phone || '').trim().slice(0, 30);
    const city = String(req.body.city || '').trim().slice(0, 80);
    const monthlyCases = String(req.body.monthly_cases || '').trim().slice(0, 40);
    const modelInterest = ['prepaid', 'cobranded', 'affiliate'].includes(req.body.model_interest)
      ? req.body.model_interest
      : 'prepaid';
    const message = String(req.body.message || '').trim().slice(0, 1000);

    if (firmName.length < 2) return res.status(400).json({ error: 'Indica el nombre del despacho o gestoría.' });
    if (contactName.length < 2) return res.status(400).json({ error: 'Indica el nombre de contacto.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Introduce un correo profesional válido.' });

    const info = db
      .prepare(`
        INSERT INTO partner_leads (firm_name, contact_name, email, phone, city, monthly_cases, model_interest, message, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new')
      `)
      .run(firmName, contactName, email, phone, city, monthlyCases, modelInterest, message);

    res.status(201).json({
      ok: true,
      leadId: info.lastInsertRowid,
      message: 'Solicitud recibida correctamente. Te contactaremos en menos de 24 h con tus 5 licencias piloto gratuitas.'
    });
  });

  // Buzón de incidencias técnicas enviado por estudiantes hacia la Mesa de Ayuda (/admin)
  router.post('/support/tickets', ticketLimiter, async (req, res) => {
    const human = await verifyHumanSubmission(req);
    if (!human.ok) return res.status(human.status).json({ error: human.error });

    const authUser = resolveAuthenticatedUser(req);
    const userId = authUser ? authUser.id : null;
    const email = String(req.body.email || '').trim().toLowerCase();
    const nombre = String(req.body.nombre || '').trim().slice(0, 80);
    const subject = String(req.body.subject || '').trim().slice(0, 120);
    const message = String(req.body.message || '').trim().slice(0, 2000);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Introduce un correo de contacto válido para responderte.' });
    }
    if (subject.length < 3) {
      return res.status(400).json({ error: 'Indica un asunto breve (mínimo 3 caracteres).' });
    }
    if (message.length < 10) {
      return res.status(400).json({ error: 'Describe brevemente la incidencia técnica (mínimo 10 caracteres).' });
    }

    const info = db
      .prepare(`
        INSERT INTO support_tickets (user_id, email, nombre, subject, message, status)
        VALUES (?, ?, ?, ?, ?, 'open')
      `)
      .run(userId, email, nombre || 'Estudiante', subject, message);

    res.status(201).json({
      ok: true,
      ticketId: info.lastInsertRowid,
      message: `Incidencia #${info.lastInsertRowid} registrada correctamente. Nuestro soporte técnico la revisará en breve.`
    });
  });

  return router;
}

module.exports = { createApiRouter };
