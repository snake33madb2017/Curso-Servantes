'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'ccse.db');

let dbInstance = null;

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayDateString(date = new Date()) {
  const d = new Date(date);
  d.setDate(d.getDate() - 1);
  return getLocalDateString(d);
}

function initDb(customPath) {
  if (dbInstance && !customPath) return dbInstance;

  const targetPath = customPath || DB_PATH;
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  const db = new Database(targetPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY,
      tarea INTEGER NOT NULL CHECK(tarea BETWEEN 1 AND 5),
      pregunta TEXT NOT NULL,
      opciones_json TEXT NOT NULL,
      respuesta_correcta INTEGER NOT NULL CHECK(respuesta_correcta BETWEEN 0 AND 2),
      explicacion_corta TEXT NOT NULL DEFAULT '',
      imagen TEXT DEFAULT NULL,
      imagen_alt TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_questions_tarea ON questions(tarea);

    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      avatar TEXT NOT NULL DEFAULT '🦉',
      color TEXT NOT NULL DEFAULT '#D95D39',
      daily_goal_questions INTEGER NOT NULL DEFAULT 10,
      xp INTEGER NOT NULL DEFAULT 0,
      streak_current INTEGER NOT NULL DEFAULT 0,
      streak_best INTEGER NOT NULL DEFAULT 0,
      last_goal_completed_date TEXT DEFAULT NULL,
      notification_enabled INTEGER NOT NULL DEFAULT 0,
      notification_time TEXT NOT NULL DEFAULT '17:30',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_question_progress (
      profile_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      consecutive_correct INTEGER NOT NULL DEFAULT 0,
      ease_factor REAL NOT NULL DEFAULT 2.5,
      interval_days INTEGER NOT NULL DEFAULT 0,
      next_review_at TEXT DEFAULT NULL,
      last_answered_at TEXT NOT NULL DEFAULT (datetime('now')),
      is_failed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (profile_id, question_id),
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
      FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_progress_review ON user_question_progress(profile_id, is_failed, next_review_at);

    CREATE TABLE IF NOT EXISTS daily_activity (
      profile_id INTEGER NOT NULL,
      activity_date TEXT NOT NULL,
      questions_answered INTEGER NOT NULL DEFAULT 0,
      correct_answers INTEGER NOT NULL DEFAULT 0,
      xp_earned INTEGER NOT NULL DEFAULT 0,
      goal_completed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (profile_id, activity_date),
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id INTEGER NOT NULL,
      mode TEXT NOT NULL,
      tarea_filter INTEGER DEFAULT NULL,
      total_questions INTEGER NOT NULL,
      correct_answers INTEGER NOT NULL,
      passed INTEGER DEFAULT NULL,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      xp_earned INTEGER NOT NULL DEFAULT 0,
      breakdown_json TEXT DEFAULT NULL,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_profile ON study_sessions(profile_id, completed_at DESC);

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_id INTEGER NOT NULL,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_notified_date TEXT DEFAULT NULL,
      FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      apellidos TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      telefono TEXT NOT NULL,
      auth_provider TEXT NOT NULL DEFAULT 'email',
      is_premium INTEGER NOT NULL DEFAULT 0,
      preguntas_gratis_usadas INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT DEFAULT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      last_login_at TEXT DEFAULT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT DEFAULT NULL,
      created_by TEXT NOT NULL DEFAULT 'self',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS promo_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      max_uses INTEGER NOT NULL DEFAULT 1,
      current_uses INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER DEFAULT NULL,
      email TEXT NOT NULL,
      nombre TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status, created_at DESC);

    CREATE TABLE IF NOT EXISTS admin_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT DEFAULT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      firm_name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT 'Extranjería y Nacionalidad',
      contact_name TEXT NOT NULL DEFAULT '',
      contact_email TEXT NOT NULL DEFAULT '',
      contact_phone TEXT NOT NULL DEFAULT '',
      plan_type TEXT NOT NULL DEFAULT 'prepaid',
      coupon_code TEXT UNIQUE DEFAULT NULL,
      max_seats INTEGER NOT NULL DEFAULT 5,
      used_seats INTEGER NOT NULL DEFAULT 0,
      commission_eur REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_partners_slug ON partners(slug);

    CREATE TABLE IF NOT EXISTS partner_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      firm_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      monthly_cases TEXT NOT NULL DEFAULT '',
      model_interest TEXT NOT NULL DEFAULT 'prepaid',
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migraciones seguras en bases de datos existentes
  const profileCols = db.prepare('PRAGMA table_info(profiles)').all().map((c) => c.name);
  if (!profileCols.includes('exam_date')) {
    db.exec('ALTER TABLE profiles ADD COLUMN exam_date TEXT DEFAULT NULL');
  }
  if (!profileCols.includes('owner_key')) {
    db.exec('ALTER TABLE profiles ADD COLUMN owner_key TEXT DEFAULT NULL');
  }
  if (!profileCols.includes('user_id')) {
    db.exec('ALTER TABLE profiles ADD COLUMN user_id INTEGER DEFAULT NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_profiles_owner ON profiles(owner_key)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_profiles_user ON profiles(user_id)');

  const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!userCols.includes('password_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT DEFAULT NULL');
  }
  if (!userCols.includes('role')) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student'");
  }
  if (!userCols.includes('last_login_at')) {
    db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT DEFAULT NULL');
  }
  if (!userCols.includes('notes')) {
    db.exec("ALTER TABLE users ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.includes('partner_id')) {
    db.exec('ALTER TABLE users ADD COLUMN partner_id INTEGER DEFAULT NULL');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_partner ON users(partner_id)');

  const couponCols = db.prepare('PRAGMA table_info(promo_codes)').all().map((c) => c.name);
  if (!couponCols.includes('partner_id')) {
    db.exec('ALTER TABLE promo_codes ADD COLUMN partner_id INTEGER DEFAULT NULL');
  }

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

function hydrateQuestion(row) {
  if (!row) return null;
  let opciones = [];
  try {
    opciones = JSON.parse(row.opciones_json);
  } catch {
    opciones = [];
  }
  return {
    id: row.id,
    tarea: row.tarea,
    pregunta: row.pregunta,
    opciones,
    respuesta_correcta: row.respuesta_correcta,
    explicacion_corta: row.explicacion_corta || '',
    imagen: row.imagen || null,
    imagen_alt: row.imagen_alt || (row.imagen ? `Recurso visual educativo de apoyo para la pregunta ${row.id}` : null)
  };
}

function computeEffectiveStreak(profile) {
  if (!profile || !profile.last_goal_completed_date) return 0;
  const today = getLocalDateString();
  const yesterday = getYesterdayDateString();
  if (profile.last_goal_completed_date === today || profile.last_goal_completed_date === yesterday) {
    return profile.streak_current;
  }
  return 0;
}

module.exports = {
  DATA_DIR,
  DB_PATH,
  initDb,
  hydrateQuestion,
  getLocalDateString,
  getYesterdayDateString,
  computeEffectiveStreak
};
