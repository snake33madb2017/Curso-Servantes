'use strict';

const express = require('express');
const { getLocalDateString } = require('./db');
const { isStripeConfigured } = require('./stripe');
const { isCloudSyncEnabled, syncUserToCloud } = require('./cloud-sync');
const { getMailerStatus, sendPasswordResetEmail } = require('./mailer');
const {
  hashPassword,
  getAdminConfig,
  safeCompareStrings,
  signAdminToken,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  getAdminFromRequest,
  generateResetCode,
  hashResetCode,
  getClientIp,
  isTurnstileConfigured
} = require('./security');

const PACK_PRICE_EUR = 14.99;

// Protección básica contra fuerza bruta en el login de administrador (máx 10 intentos / 15 min por IP)
const loginAttempts = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = loginAttempts.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  loginAttempts.set(ip, entry);
  return entry;
}

function logAudit(db, adminEmail, action, targetType = '', targetId = null, details = '') {
  try {
    db.prepare(`
      INSERT INTO admin_audit_log (admin_email, action, target_type, target_id, details)
      VALUES (?, ?, ?, ?, ?)
    `).run(adminEmail, action, targetType, targetId !== null ? String(targetId) : null, details);
  } catch {
    /* No bloquear la operación principal si falla auditoría */
  }
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function createAdminRouter(db) {
  const router = express.Router();

  // ================= LOGIN / LOGOUT / SESIÓN =================
  router.post('/login', (req, res) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (rate.count >= 10) {
      return res.status(429).json({
        error: 'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentarlo.'
      });
    }

    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const cfg = getAdminConfig();

    const emailOk = safeCompareStrings(email, cfg.email);
    const passOk = safeCompareStrings(password, cfg.password);

    if (!emailOk || !passOk) {
      rate.count += 1;
      return res.status(401).json({ error: 'Credenciales de administrador incorrectas.' });
    }

    rate.count = 0;
    const token = signAdminToken(cfg.email);
    setAdminSessionCookie(req, res, token);
    logAudit(db, cfg.email, 'admin_login', 'session', null, `IP: ${ip}`);

    res.json({
      ok: true,
      admin: {
        email: cfg.email,
        isProductionConfigured: cfg.isProductionConfigured,
        source: cfg.source
      }
    });
  });

  router.post('/logout', (req, res) => {
    const admin = getAdminFromRequest(req);
    if (admin) logAudit(db, admin.email, 'admin_logout', 'session', null, '');
    clearAdminSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.get('/me', (req, res) => {
    const admin = getAdminFromRequest(req);
    if (!admin) {
      return res.status(401).json({ authenticated: false });
    }
    const cfg = getAdminConfig();
    res.json({
      authenticated: true,
      admin: {
        email: admin.email,
        isProductionConfigured: cfg.isProductionConfigured,
        source: cfg.source
      }
    });
  });

  // Middleware de protección para todas las rutas CMS
  router.use((req, res, next) => {
    const admin = getAdminFromRequest(req);
    if (!admin) {
      return res.status(401).json({ error: 'Sesión de administrador requerida.' });
    }
    req.admin = admin;
    next();
  });

  // ================= OVERVIEW & REPORTES =================
  router.get('/overview', (_req, res) => {
    const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
    const premiumUsers = db.prepare('SELECT COUNT(*) as c FROM users WHERE is_premium = 1').get().c;
    const freeUsers = totalUsers - premiumUsers;
    const conversionPct = totalUsers > 0 ? Math.round((premiumUsers / totalUsers) * 1000) / 10 : 0;
    const estimatedRevenueEur = Math.round(premiumUsers * PACK_PRICE_EUR * 100) / 100;

    const today = getLocalDateString();
    const regToday = db
      .prepare("SELECT COUNT(*) as c FROM users WHERE substr(created_at, 1, 10) = ?")
      .get(today).c;
    const regLast7 = db
      .prepare("SELECT COUNT(*) as c FROM users WHERE datetime(created_at) >= datetime('now', '-7 days')")
      .get().c;

    const openTickets = db.prepare("SELECT COUNT(*) as c FROM support_tickets WHERE status != 'resolved'").get().c;
    const activeCoupons = db.prepare('SELECT COUNT(*) as c FROM promo_codes WHERE is_active = 1').get().c;
    const activePartners = db.prepare('SELECT COUNT(*) as c FROM partners WHERE is_active = 1').get().c;
    const newPartnerLeads = db.prepare("SELECT COUNT(*) as c FROM partner_leads WHERE status = 'new'").get().c;
    const totalSimulacros = db.prepare("SELECT COUNT(*) as c FROM study_sessions WHERE mode = 'simulacro'").get().c;
    const passedSimulacros = db
      .prepare("SELECT COUNT(*) as c FROM study_sessions WHERE mode = 'simulacro' AND passed = 1")
      .get().c;
    const totalAnswers = db.prepare('SELECT COALESCE(SUM(attempts), 0) as c FROM user_question_progress').get().c;
    const activeProfiles = db.prepare('SELECT COUNT(*) as c FROM profiles').get().c;

    // Registros diarios últimos 14 días
    const signups14Days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ds = getLocalDateString(d);
      const count = db.prepare('SELECT COUNT(*) as c FROM users WHERE substr(created_at, 1, 10) = ?').get(ds).c;
      signups14Days.push({
        date: ds,
        label: ds.slice(5),
        count
      });
    }

    // Top 10 preguntas más falladas por todos los estudiantes
    const hardestQuestions = db
      .prepare(`
        SELECT
          q.id,
          q.tarea,
          q.pregunta,
          SUM(p.attempts) as total_attempts,
          SUM(p.wrong_count) as total_wrong
        FROM user_question_progress p
        JOIN questions q ON q.id = p.question_id
        GROUP BY q.id
        HAVING total_attempts >= 1 AND total_wrong > 0
        ORDER BY (CAST(total_wrong AS REAL) / total_attempts) DESC, total_wrong DESC
        LIMIT 10
      `)
      .all()
      .map((r) => ({
        ...r,
        error_rate_pct: r.total_attempts > 0 ? Math.round((r.total_wrong / r.total_attempts) * 100) : 0
      }));

    const recentAudit = db
      .prepare('SELECT * FROM admin_audit_log ORDER BY id DESC LIMIT 20')
      .all();

    const adminCfg = getAdminConfig();
    const mailerStatus = getMailerStatus();

    res.json({
      kpis: {
        totalUsers,
        premiumUsers,
        freeUsers,
        conversionPct,
        estimatedRevenueEur,
        regToday,
        regLast7,
        openTickets,
        activeCoupons,
        activePartners,
        newPartnerLeads,
        totalSimulacros,
        passedSimulacros,
        totalAnswers,
        activeProfiles
      },
      signups14Days,
      hardestQuestions,
      recentAudit,
      systemHealth: {
        adminEnvConfigured: adminCfg.isProductionConfigured,
        stripeConfigured: isStripeConfigured() || Boolean(process.env.STRIPE_PAYMENT_LINK),
        stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
        mailerConfigured: mailerStatus.configured,
        mailerProvider: mailerStatus.provider,
        cloudSyncConfigured: isCloudSyncEnabled(),
        turnstileConfigured: isTurnstileConfigured()
      }
    });
  });

  // ================= USUARIOS & SUSCRIPCIONES (MESA DE AYUDA) =================
  router.get('/users', (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const plan = String(req.query.plan || 'all').toLowerCase();

    let where = '1=1';
    const params = [];

    if (plan === 'premium') {
      where += ' AND u.is_premium = 1';
    } else if (plan === 'free') {
      where += ' AND u.is_premium = 0';
    }

    if (search) {
      where += ' AND (LOWER(u.nombre) LIKE ? OR LOWER(u.apellidos) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.telefono) LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    const rows = db
      .prepare(`
        SELECT
          u.id,
          u.nombre,
          u.apellidos,
          u.email,
          u.telefono,
          u.auth_provider,
          u.is_premium,
          u.preguntas_gratis_usadas,
          CASE WHEN u.password_hash IS NOT NULL THEN 1 ELSE 0 END as has_password,
          u.last_login_at,
          u.notes,
          u.created_at,
          (SELECT COUNT(*) FROM profiles p WHERE p.user_id = u.id) as profiles_count,
          (SELECT COALESCE(SUM(xp), 0) FROM profiles p WHERE p.user_id = u.id) as total_xp,
          (SELECT COUNT(*) FROM study_sessions s JOIN profiles p ON p.id = s.profile_id WHERE p.user_id = u.id) as sessions_count
        FROM users u
        WHERE ${where}
        ORDER BY u.id DESC
        LIMIT 300
      `)
      .all(...params);

    res.json({ users: rows });
  });

  router.patch('/users/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Usuario no encontrado.' });

    const nombre = req.body.nombre !== undefined ? String(req.body.nombre).trim() : existing.nombre;
    const apellidos = req.body.apellidos !== undefined ? String(req.body.apellidos).trim() : existing.apellidos;
    const email = req.body.email !== undefined ? String(req.body.email).trim().toLowerCase() : existing.email;
    const telefono = req.body.telefono !== undefined ? String(req.body.telefono).trim() : existing.telefono;
    const isPremium = req.body.is_premium !== undefined ? (req.body.is_premium ? 1 : 0) : existing.is_premium;
    const notes = req.body.notes !== undefined ? String(req.body.notes).trim().slice(0, 500) : existing.notes || '';

    if (nombre.length < 2) return res.status(400).json({ error: 'Nombre demasiado corto.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Correo inválido.' });

    if (email !== existing.email) {
      const dup = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, id);
      if (dup) return res.status(409).json({ error: 'Ya existe otra cuenta con ese correo.' });
    }

    db.prepare(`
      UPDATE users
      SET nombre = ?, apellidos = ?, email = ?, telefono = ?, is_premium = ?, notes = ?
      WHERE id = ?
    `).run(nombre, apellidos, email, telefono, isPremium, notes, id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    syncUserToCloud(updated);

    const changes = [];
    if (isPremium !== existing.is_premium) changes.push(isPremium ? 'Activado Pack Completo' : 'Revocado Pack Completo');
    if (email !== existing.email) changes.push(`Correo → ${email}`);
    if (notes !== (existing.notes || '')) changes.push('Notas actualizadas');
    logAudit(db, req.admin.email, 'update_user', 'user', id, changes.join(' · ') || 'Ficha actualizada');

    res.json({ ok: true, user: { ...updated, password_hash: undefined, has_password: Boolean(updated.password_hash) } });
  });

  // Mesa de Ayuda: generar código/enlace de recuperación de contraseña (válido 24h)
  router.post('/users/:id/reset-code', async (req, res) => {
    const id = Number(req.params.id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });

    const sendEmail = Boolean(req.body.sendEmail);
    const code = generateResetCode();
    const codeHash = hashResetCode(code);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL").run(user.id);
    db.prepare(`
      INSERT INTO password_resets (user_id, code_hash, expires_at, created_by)
      VALUES (?, ?, ?, 'admin')
    `).run(user.id, codeHash, expiresAt);

    const origin = `${req.protocol}://${req.get('host')}`;
    const resetUrl = `${origin}/app?resetEmail=${encodeURIComponent(user.email)}&resetCode=${encodeURIComponent(code)}`;

    let emailResult = null;
    if (sendEmail) {
      emailResult = await sendPasswordResetEmail({
        to: user.email,
        nombre: user.nombre,
        code,
        resetUrl,
        expiresLabel: '24 horas'
      });
    }

    logAudit(db, req.admin.email, 'generate_reset_code', 'user', user.id, `Para ${user.email}${sendEmail ? ' (con envío email)' : ''}`);

    res.json({
      ok: true,
      email: user.email,
      code,
      resetUrl,
      expiresAt,
      emailSent: Boolean(emailResult && emailResult.sent),
      emailReason: emailResult?.reason || null
    });
  });

  // Mesa de Ayuda: asignar contraseña temporal directa si el alumno lo solicita
  router.post('/users/:id/set-password', (req, res) => {
    const id = Number(req.params.id);
    const newPassword = String(req.body.newPassword || '');
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'La contraseña temporal debe tener al menos 6 caracteres.' });
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), id);
    logAudit(db, req.admin.email, 'set_temp_password', 'user', id, `Contraseña restablecida para ${user.email}`);
    res.json({ ok: true });
  });

  router.delete('/users/:id', (req, res) => {
    const id = Number(req.params.id);
    const user = db.prepare('SELECT id, email FROM users WHERE id = ?').get(id);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });

    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    db.prepare('UPDATE profiles SET user_id = NULL WHERE user_id = ?').run(id);
    logAudit(db, req.admin.email, 'delete_user', 'user', id, `Eliminado: ${user.email}`);
    res.json({ ok: true, deletedId: id });
  });

  // Exportación CSV compatible con Excel (UTF-8 BOM)
  router.get('/export/users.csv', (req, res) => {
    const rows = db
      .prepare(`
        SELECT id, nombre, apellidos, email, telefono, auth_provider, is_premium, preguntas_gratis_usadas, last_login_at, created_at, notes
        FROM users
        ORDER BY id DESC
      `)
      .all();

    const headers = ['ID', 'Nombre', 'Apellidos', 'Correo', 'Telefono', 'Proveedor', 'Plan', 'PreguntasGratisUsadas', 'UltimoAcceso', 'FechaRegistro', 'Notas'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.nombre,
          r.apellidos,
          r.email,
          r.telefono,
          r.auth_provider,
          r.is_premium ? 'Pack Completo (14.99 EUR)' : 'Prueba gratuita',
          r.preguntas_gratis_usadas,
          r.last_login_at || '',
          r.created_at,
          r.notes || ''
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    logAudit(db, req.admin.email, 'export_csv', 'users', null, `${rows.length} registros exportados`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ccse-studio-usuarios-${getLocalDateString()}.csv"`);
    res.send(`\uFEFF${lines.join('\r\n')}`);
  });

  // ================= CUPONES PROMOCIONALES =================
  router.get('/coupons', (_req, res) => {
    const coupons = db.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all();
    res.json({ coupons });
  });

  router.post('/coupons', (req, res) => {
    const code = String(req.body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const description = String(req.body.description || '').trim().slice(0, 140);
    const maxUses = Math.max(1, Math.min(10000, Number(req.body.max_uses || 1)));
    const expiresAt = req.body.expires_at ? String(req.body.expires_at).trim() : null;

    if (code.length < 4 || code.length > 24) {
      return res.status(400).json({ error: 'El código debe tener entre 4 y 24 caracteres (letras/números).' });
    }

    const dup = db.prepare('SELECT id FROM promo_codes WHERE code = ?').get(code);
    if (dup) return res.status(409).json({ error: 'Ya existe un cupón con ese código.' });

    const info = db
      .prepare(`
        INSERT INTO promo_codes (code, description, max_uses, current_uses, is_active, expires_at)
        VALUES (?, ?, ?, 0, 1, ?)
      `)
      .run(code, description, maxUses, expiresAt || null);

    const created = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(info.lastInsertRowid);
    logAudit(db, req.admin.email, 'create_coupon', 'coupon', created.id, `${code} (máx ${maxUses} usos)`);
    res.status(201).json({ coupon: created });
  });

  router.patch('/coupons/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Cupón no encontrado.' });

    const isActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    const maxUses =
      req.body.max_uses !== undefined ? Math.max(1, Math.min(10000, Number(req.body.max_uses))) : existing.max_uses;

    db.prepare('UPDATE promo_codes SET is_active = ?, max_uses = ? WHERE id = ?').run(isActive, maxUses, id);
    const updated = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
    logAudit(db, req.admin.email, 'update_coupon', 'coupon', id, `${updated.code}: activo=${isActive}`);
    res.json({ coupon: updated });
  });

  router.delete('/coupons/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, code FROM promo_codes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Cupón no encontrado.' });
    db.prepare('DELETE FROM promo_codes WHERE id = ?').run(id);
    logAudit(db, req.admin.email, 'delete_coupon', 'coupon', id, `Eliminado: ${existing.code}`);
    res.json({ ok: true });
  });

  // ================= TICKETS DE SOPORTE (MESA DE AYUDA) =================
  router.get('/tickets', (req, res) => {
    const status = String(req.query.status || 'all').toLowerCase();
    let rows;
    if (['open', 'in_progress', 'resolved'].includes(status)) {
      rows = db.prepare('SELECT * FROM support_tickets WHERE status = ? ORDER BY id DESC LIMIT 200').all(status);
    } else {
      rows = db.prepare('SELECT * FROM support_tickets ORDER BY CASE status WHEN \'open\' THEN 0 WHEN \'in_progress\' THEN 1 ELSE 2 END, id DESC LIMIT 200').all();
    }
    res.json({ tickets: rows });
  });

  router.patch('/tickets/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Ticket no encontrado.' });

    const nextStatus = ['open', 'in_progress', 'resolved'].includes(req.body.status) ? req.body.status : existing.status;
    const adminNotes =
      req.body.admin_notes !== undefined ? String(req.body.admin_notes).trim().slice(0, 1000) : existing.admin_notes;

    db.prepare(`
      UPDATE support_tickets
      SET status = ?, admin_notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, adminNotes, id);

    const updated = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id);
    logAudit(db, req.admin.email, 'update_ticket', 'ticket', id, `Estado → ${nextStatus}`);
    res.json({ ticket: updated });
  });

  // ================= DESPACHOS / PARTNERS B2B =================
  function slugifyFirm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42);
  }

  router.get('/partners', (_req, res) => {
    const partners = db
      .prepare(`
        SELECT
          p.*,
          (SELECT COUNT(*) FROM users u WHERE u.partner_id = p.id) as registered_users,
          (SELECT COUNT(*) FROM users u WHERE u.partner_id = p.id AND u.is_premium = 1) as premium_users,
          (SELECT current_uses FROM promo_codes c WHERE c.code = p.coupon_code LIMIT 1) as coupon_uses,
          (SELECT max_uses FROM promo_codes c WHERE c.code = p.coupon_code LIMIT 1) as coupon_max_uses
        FROM partners p
        ORDER BY p.id DESC
      `)
      .all()
      .map((p) => ({
        ...p,
        estimated_commission_eur:
          p.plan_type === 'affiliate'
            ? Math.round((p.premium_users || 0) * (Number(p.commission_eur) || 0) * 100) / 100
            : 0
      }));

    const leads = db
      .prepare("SELECT * FROM partner_leads ORDER BY CASE status WHEN 'new' THEN 0 WHEN 'pilot' THEN 1 WHEN 'client' THEN 2 ELSE 3 END, id DESC LIMIT 150")
      .all();

    res.json({ partners, leads });
  });

  router.post('/partners', (req, res) => {
    const firmName = String(req.body.firm_name || '').trim().slice(0, 100);
    const rawSlug = String(req.body.slug || '').trim() || firmName;
    const slug = slugifyFirm(rawSlug);
    const tagline = String(req.body.tagline || 'Extranjería y Nacionalidad').trim().slice(0, 100);
    const contactName = String(req.body.contact_name || '').trim().slice(0, 90);
    const contactEmail = String(req.body.contact_email || '').trim().toLowerCase().slice(0, 120);
    const contactPhone = String(req.body.contact_phone || '').trim().slice(0, 30);
    const planType = ['prepaid', 'cobranded', 'affiliate'].includes(req.body.plan_type) ? req.body.plan_type : 'prepaid';
    const rawCode = String(req.body.coupon_code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const couponCode = rawCode || `DESP-${slug.toUpperCase().replace(/-/g, '').slice(0, 10)}`;
    const maxSeats = Math.max(1, Math.min(10000, Number(req.body.max_seats || 5)));
    const commissionEur = Math.max(0, Math.min(14.99, Number(req.body.commission_eur || (planType === 'affiliate' ? 4 : 0))));
    const notes = String(req.body.notes || '').trim().slice(0, 500);

    if (firmName.length < 2) return res.status(400).json({ error: 'Introduce el nombre del despacho.' });
    if (slug.length < 2) return res.status(400).json({ error: 'Introduce un identificador (slug) válido.' });
    if (couponCode.length < 4 || couponCode.length > 24) {
      return res.status(400).json({ error: 'El código del despacho debe tener entre 4 y 24 caracteres.' });
    }

    if (db.prepare('SELECT id FROM partners WHERE slug = ?').get(slug)) {
      return res.status(409).json({ error: 'Ya existe un despacho con ese enlace (slug).' });
    }
    if (
      db.prepare('SELECT id FROM partners WHERE coupon_code = ?').get(couponCode) ||
      db.prepare('SELECT id FROM promo_codes WHERE code = ?').get(couponCode)
    ) {
      return res.status(409).json({ error: 'Ese código promocional ya existe. Elige otro.' });
    }

    const createTx = db.transaction(() => {
      const pInfo = db
        .prepare(`
          INSERT INTO partners (slug, firm_name, tagline, contact_name, contact_email, contact_phone, plan_type, coupon_code, max_seats, commission_eur, is_active, notes)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `)
        .run(slug, firmName, tagline, contactName, contactEmail, contactPhone, planType, couponCode, maxSeats, commissionEur, notes);

      // Crear automáticamente su cupón vinculado (para prepago/co-branded/piloto)
      if (planType !== 'affiliate') {
        db.prepare(`
          INSERT INTO promo_codes (code, description, max_uses, current_uses, is_active, partner_id)
          VALUES (?, ?, ?, 0, 1, ?)
        `).run(couponCode, `Despacho B2B: ${firmName}`, maxSeats, pInfo.lastInsertRowid);
      }

      return db.prepare('SELECT * FROM partners WHERE id = ?').get(pInfo.lastInsertRowid);
    });

    const created = createTx();
    logAudit(db, req.admin.email, 'create_partner', 'partner', created.id, `${firmName} (${planType}, cupón ${couponCode}, ${maxSeats} plazas)`);
    res.status(201).json({ partner: created });
  });

  router.patch('/partners/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM partners WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Despacho no encontrado.' });

    const firmName = req.body.firm_name !== undefined ? String(req.body.firm_name).trim().slice(0, 100) : existing.firm_name;
    const tagline = req.body.tagline !== undefined ? String(req.body.tagline).trim().slice(0, 100) : existing.tagline;
    const isActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    const maxSeats =
      req.body.max_seats !== undefined ? Math.max(1, Math.min(10000, Number(req.body.max_seats))) : existing.max_seats;
    const commissionEur =
      req.body.commission_eur !== undefined ? Math.max(0, Math.min(14.99, Number(req.body.commission_eur))) : existing.commission_eur;
    const notes = req.body.notes !== undefined ? String(req.body.notes).trim().slice(0, 500) : existing.notes;

    const updTx = db.transaction(() => {
      db.prepare(`
        UPDATE partners
        SET firm_name = ?, tagline = ?, is_active = ?, max_seats = ?, commission_eur = ?, notes = ?
        WHERE id = ?
      `).run(firmName, tagline, isActive, maxSeats, commissionEur, notes, id);

      if (existing.coupon_code) {
        db.prepare('UPDATE promo_codes SET is_active = ?, max_uses = ? WHERE code = ?')
          .run(isActive, maxSeats, existing.coupon_code);
      }
    });
    updTx();

    const updated = db.prepare('SELECT * FROM partners WHERE id = ?').get(id);
    logAudit(db, req.admin.email, 'update_partner', 'partner', id, `${firmName}: activo=${isActive}, plazas=${maxSeats}`);
    res.json({ partner: updated });
  });

  router.delete('/partners/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM partners WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Despacho no encontrado.' });

    const delTx = db.transaction(() => {
      if (existing.coupon_code) {
        db.prepare('DELETE FROM promo_codes WHERE code = ?').run(existing.coupon_code);
      }
      db.prepare('UPDATE users SET partner_id = NULL WHERE partner_id = ?').run(id);
      db.prepare('DELETE FROM partners WHERE id = ?').run(id);
    });
    delTx();

    logAudit(db, req.admin.email, 'delete_partner', 'partner', id, `Eliminado: ${existing.firm_name}`);
    res.json({ ok: true });
  });

  router.patch('/partner-leads/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Solicitud no encontrada.' });

    const nextStatus = ['new', 'pilot', 'client', 'archived'].includes(req.body.status) ? req.body.status : existing.status;
    const adminNotes =
      req.body.admin_notes !== undefined ? String(req.body.admin_notes).trim().slice(0, 1000) : existing.admin_notes;

    db.prepare('UPDATE partner_leads SET status = ?, admin_notes = ? WHERE id = ?').run(nextStatus, adminNotes, id);
    const updated = db.prepare('SELECT * FROM partner_leads WHERE id = ?').get(id);
    logAudit(db, req.admin.email, 'update_partner_lead', 'partner_lead', id, `${existing.firm_name} → ${nextStatus}`);
    res.json({ lead: updated });
  });

  return router;
}

module.exports = { createAdminRouter };
