'use strict';

const fs = require('fs');
const path = require('path');
const webpush = require('web-push');
const cron = require('node-cron');
const { DATA_DIR, getLocalDateString, computeEffectiveStreak } = require('./db');

const VAPID_FILE = path.join(DATA_DIR, 'vapid.json');

let cachedKeys = null;
let cronJob = null;

function ensureVapidKeys() {
  if (cachedKeys) return cachedKeys;

  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cachedKeys = {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
      subject: process.env.VAPID_SUBJECT || 'mailto:ccse-studio@localhost.local'
    };
  } else if (fs.existsSync(VAPID_FILE)) {
    const stored = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8'));
    cachedKeys = {
      publicKey: stored.publicKey,
      privateKey: stored.privateKey,
      subject: stored.subject || 'mailto:ccse-studio@localhost.local'
    };
  } else {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = webpush.generateVAPIDKeys();
    cachedKeys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject: 'mailto:ccse-studio@localhost.local',
      createdAt: new Date().toISOString()
    };
    fs.writeFileSync(VAPID_FILE, JSON.stringify(cachedKeys, null, 2) + '\n', { mode: 0o600 });
    console.log('🔐 Claves VAPID generadas automáticamente en data/vapid.json');
  }

  webpush.setVapidDetails(cachedKeys.subject, cachedKeys.publicKey, cachedKeys.privateKey);
  return cachedKeys;
}

async function sendNotificationToProfile(db, profileId, payload) {
  ensureVapidKeys();

  const subs = db
    .prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE profile_id = ?')
    .all(profileId);

  if (subs.length === 0) {
    return { sent: 0, failed: 0, total: 0, reason: 'no_subscriptions' };
  }

  const bodyStr = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  const deleteStmt = db.prepare('DELETE FROM push_subscriptions WHERE id = ?');

  for (const sub of subs) {
    const pushSub = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.p256dh,
        auth: sub.auth
      }
    };

    try {
      await webpush.sendNotification(pushSub, bodyStr, { TTL: 3600 });
      sent++;
    } catch (err) {
      failed++;
      // Limpia suscripciones caducadas o revocadas por el navegador
      if (err && (err.statusCode === 404 || err.statusCode === 410)) {
        deleteStmt.run(sub.id);
      } else {
        console.warn(`⚠️  Error al enviar push al perfil ${profileId}:`, err.message || err);
      }
    }
  }

  return { sent, failed, total: subs.length };
}

async function checkAndSendDailyReminders(db, now = new Date()) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const currentTime = `${hh}:${mm}`;
  const today = getLocalDateString(now);

  const profiles = db
    .prepare(`
      SELECT * FROM profiles
      WHERE notification_enabled = 1 AND notification_time = ?
    `)
    .all(currentTime);

  if (profiles.length === 0) return;

  const markNotifiedStmt = db.prepare(`
    UPDATE push_subscriptions SET last_notified_date = ? WHERE profile_id = ?
  `);

  for (const profile of profiles) {
    // Lógica anti-spam tipo Duolingo: si ya completó su meta diaria de hoy, NO molestamos
    const activity = db
      .prepare('SELECT questions_answered, goal_completed FROM daily_activity WHERE profile_id = ? AND activity_date = ?')
      .get(profile.id, today);

    if (activity && activity.goal_completed === 1) {
      continue;
    }

    // Evita enviar duplicados si ya se notificó hoy
    const pendingSubs = db
      .prepare(`
        SELECT COUNT(*) as c FROM push_subscriptions
        WHERE profile_id = ? AND (last_notified_date IS NULL OR last_notified_date != ?)
      `)
      .get(profile.id, today);

    if (!pendingSubs || pendingSubs.c === 0) {
      continue;
    }

    const streak = computeEffectiveStreak(profile);
    const answeredToday = activity ? activity.questions_answered : 0;
    const remaining = Math.max(1, profile.daily_goal_questions - answeredToday);

    const title =
      streak > 0
        ? `🔥 ¡Cuida tu racha de ${streak} ${streak === 1 ? 'día' : 'días'}, ${profile.name}!`
        : `🇪🇸 Tu sesión diaria de CCSE Studio te espera`;

    const body =
      answeredToday > 0
        ? `¡Ya casi lo logras! Te faltan solo ${remaining} preguntas para completar tu meta de hoy.`
        : `Dedica 3 minutos ahora (${remaining} preguntas) y avanza hacia tu examen de nacionalidad.`;

    const result = await sendNotificationToProfile(db, profile.id, {
      title,
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `ccse-daily-${profile.id}-${today}`,
      data: {
        url: '/?launch=quick',
        profileId: profile.id
      }
    });

    if (result.sent > 0) {
      markNotifiedStmt.run(today, profile.id);
      console.log(`🔔 Recordatorio diario enviado a ${profile.name} (${currentTime}) → ${result.sent} dispositivo(s)`);
    }
  }
}

function startPushScheduler(db) {
  ensureVapidKeys();

  if (cronJob) {
    cronJob.stop();
  }

  // Revisa cada minuto para respetar la hora preferida de cada perfil (por defecto 17:30, rango recomendado 17:00-18:00)
  cronJob = cron.schedule('* * * * *', () => {
    checkAndSendDailyReminders(db).catch((err) => {
      console.error('Error en el programador de notificaciones:', err);
    });
  });

  console.log('⏰ Programador de recordatorios push activo (por defecto 17:30, configurable entre 17:00 y 18:00)');
  return cronJob;
}

module.exports = {
  ensureVapidKeys,
  sendNotificationToProfile,
  checkAndSendDailyReminders,
  startPushScheduler
};
