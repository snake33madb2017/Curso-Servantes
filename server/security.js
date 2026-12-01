'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR } = require('./db');

const ADMIN_COOKIE_NAME = 'ccse_admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 horas
const SECRET_FILE = path.join(DATA_DIR, 'admin-secret.json');
const LOCAL_ADMIN_FILE = path.join(DATA_DIR, 'admin-local.json');

let cachedSecret = null;
let cachedLocalCreds = null;

function hashPassword(password) {
  const pwd = String(password || '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pwd, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, keyHex] = parts;
  try {
    const derived = crypto.scryptSync(String(password || ''), salt, 64);
    const expected = Buffer.from(keyHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function getSessionSecret() {
  if (process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.length >= 16) {
    return process.env.ADMIN_SESSION_SECRET;
  }
  if (cachedSecret) return cachedSecret;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8'));
      if (parsed && parsed.secret) {
        cachedSecret = parsed.secret;
        return cachedSecret;
      }
    }
  } catch {
    /* Regenerar si el archivo está corrupto */
  }
  cachedSecret = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SECRET_FILE, JSON.stringify({ secret: cachedSecret, createdAt: new Date().toISOString() }, null, 2));
  } catch {
    /* Mantener en memoria si no se puede escribir */
  }
  return cachedSecret;
}

function getAdminConfig() {
  const envEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const envPassword = String(process.env.ADMIN_PASSWORD || '');

  if (envEmail && envPassword) {
    return {
      email: envEmail,
      password: envPassword,
      source: 'env',
      isProductionConfigured: true
    };
  }

  // Fallback local automático guardado en data/admin-local.json (ignorado por Git)
  if (!cachedLocalCreds) {
    try {
      if (fs.existsSync(LOCAL_ADMIN_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_ADMIN_FILE, 'utf8'));
        if (parsed && parsed.email && parsed.password) {
          cachedLocalCreds = parsed;
        }
      }
    } catch {
      cachedLocalCreds = null;
    }
  }

  if (!cachedLocalCreds) {
    cachedLocalCreds = {
      email: envEmail || 'admin@ccsestudio.local',
      password: `CCSE-${crypto.randomBytes(4).toString('hex').toUpperCase()}-2026`,
      createdAt: new Date().toISOString()
    };
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(LOCAL_ADMIN_FILE, JSON.stringify(cachedLocalCreds, null, 2));
    } catch {
      /* Mantener en memoria */
    }
  }

  return {
    email: cachedLocalCreds.email.toLowerCase(),
    password: cachedLocalCreds.password,
    source: 'local_file',
    isProductionConfigured: false
  };
}

function safeCompareStrings(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(email) {
  const payload = {
    email: String(email).toLowerCase(),
    role: 'admin',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyAdminToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  if (!safeCompareStrings(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || payload.role !== 'admin') return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const raw = req.headers?.cookie || '';
  const out = {};
  raw.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  });
  return out;
}

function isSecureRequest(req) {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https';
}

function setAdminSessionCookie(req, res, token) {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAdminSessionCookie(req, res) {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    'Max-Age=0'
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getAdminFromRequest(req) {
  const cookies = parseCookies(req);
  const cookieToken = cookies[ADMIN_COOKIE_NAME];
  if (cookieToken) {
    const parsed = verifyAdminToken(cookieToken);
    if (parsed) return parsed;
  }
  const auth = String(req.headers?.authorization || '');
  if (auth.startsWith('Bearer ')) {
    return verifyAdminToken(auth.slice(7).trim());
  }
  return null;
}

function generateResetCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashResetCode(code) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(String(code || '').trim())
    .digest('hex');
}

module.exports = {
  ADMIN_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  getAdminConfig,
  safeCompareStrings,
  signAdminToken,
  verifyAdminToken,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  getAdminFromRequest,
  generateResetCode,
  hashResetCode
};
