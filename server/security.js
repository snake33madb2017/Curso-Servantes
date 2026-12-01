'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR } = require('./db');

const ADMIN_COOKIE_NAME = 'ccse_admin_session';
const USER_COOKIE_NAME = 'ccse_user_session';
const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 horas
const USER_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 días
const SECRET_FILE = path.join(DATA_DIR, 'admin-secret.json');
const LOCAL_ADMIN_FILE = path.join(DATA_DIR, 'admin-local.json');

let cachedSecret = null;
let cachedLocalCreds = null;

// ================= CONTRASEÑAS (SCRYPT + TIMING-SAFE) =================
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

// ================= SECRETO DE SESIÓN Y CREDENCIALES ADMIN =================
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

// ================= TOKENS FIRMADOS HMAC-SHA256 =================
function signPayload(payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySignedToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  if (!safeCompareStrings(sig, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number') return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function signAdminToken(email) {
  const now = Math.floor(Date.now() / 1000);
  return signPayload({
    email: String(email).toLowerCase(),
    role: 'admin',
    iat: now,
    exp: now + ADMIN_SESSION_TTL_SECONDS
  });
}

function verifyAdminToken(token) {
  const payload = verifySignedToken(token);
  if (!payload || payload.role !== 'admin') return null;
  return payload;
}

function signUserToken(userId, email) {
  const now = Math.floor(Date.now() / 1000);
  return signPayload({
    uid: Number(userId),
    email: String(email || '').toLowerCase(),
    role: 'student',
    iat: now,
    exp: now + USER_SESSION_TTL_SECONDS
  });
}

function verifyUserToken(token) {
  const payload = verifySignedToken(token);
  if (!payload || payload.role !== 'student' || !payload.uid) return null;
  return payload;
}

// ================= COOKIES HTTP-ONLY =================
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

function appendCookie(res, cookieStr) {
  if (typeof res.append === 'function') {
    res.append('Set-Cookie', cookieStr);
    return;
  }
  const prev = res.getHeader('Set-Cookie');
  if (!prev) res.setHeader('Set-Cookie', cookieStr);
  else if (Array.isArray(prev)) res.setHeader('Set-Cookie', [...prev, cookieStr]);
  else res.setHeader('Set-Cookie', [prev, cookieStr]);
}

function setAdminSessionCookie(req, res, token) {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/',
    `Max-Age=${ADMIN_SESSION_TTL_SECONDS}`
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  appendCookie(res, parts.join('; '));
}

function clearAdminSessionCookie(req, res) {
  const parts = [`${ADMIN_COOKIE_NAME}=`, 'HttpOnly', 'SameSite=Strict', 'Path=/', 'Max-Age=0'];
  if (isSecureRequest(req)) parts.push('Secure');
  appendCookie(res, parts.join('; '));
}

function setUserSessionCookie(req, res, userRow) {
  const token = signUserToken(userRow.id, userRow.email);
  const parts = [
    `${USER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${USER_SESSION_TTL_SECONDS}`
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  appendCookie(res, parts.join('; '));
}

function clearUserSessionCookie(req, res) {
  const parts = [`${USER_COOKIE_NAME}=`, 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=0'];
  if (isSecureRequest(req)) parts.push('Secure');
  appendCookie(res, parts.join('; '));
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

function getUserFromRequest(req) {
  const cookies = parseCookies(req);
  const cookieToken = cookies[USER_COOKIE_NAME];
  if (!cookieToken) return null;
  return verifyUserToken(cookieToken);
}

// ================= CÓDIGOS TEMPORALES DE RECUPERACIÓN =================
function generateResetCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashResetCode(code) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(String(code || '').trim())
    .digest('hex');
}

// ================= IP REAL, RATE LIMITING Y ANTI-BOTS =================
function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (cfIp) return String(cfIp).trim();
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return String(req.ip || req.socket?.remoteAddress || 'unknown');
}

function createRateLimiter({ windowMs = 60_000, max = 60, keyPrefix = 'global', message = 'Demasiadas peticiones. Inténtalo de nuevo en unos instantes.' } = {}) {
  const store = new Map();
  let lastSweep = Date.now();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    // Limpieza periódica para evitar consumo creciente de memoria bajo ataques multi-IP
    if (now - lastSweep > Math.max(windowMs, 60_000) || store.size > 10_000) {
      for (const [k, entry] of store.entries()) {
        if (now > entry.resetAt) store.delete(k);
      }
      lastSweep = now;
    }

    const ip = getClientIp(req);
    const key = `${keyPrefix}:${ip}`;
    let entry = store.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      store.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (entry.count > max) {
      const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({ error: message, retryAfterSeconds: retrySec });
    }

    next();
  };
}

// Cabeceras HTTP de seguridad estándar (estilo Helmet sin dependencias)
function securityHeadersMiddleware(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (isSecureRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' https://challenges.cloudflare.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' https://challenges.cloudflare.com",
      "frame-src 'self' https://challenges.cloudflare.com",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'"
    ].join('; ')
  );
  next();
}

// Protección anti-CSRF por verificación de Origin en mutaciones
function sameOriginGuard(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();

  const origin = req.headers.origin;
  if (!origin) return next();

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    if (expectedHost && originHost !== expectedHost) {
      return res.status(403).json({ error: 'Solicitud bloqueada por política de origen.' });
    }
  } catch {
    return res.status(403).json({ error: 'Cabecera Origin inválida.' });
  }
  next();
}

// Defensa anti-bots (honeypot + verificación opcional de Cloudflare Turnstile)
function isTurnstileConfigured() {
  return Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);
}

async function verifyTurnstileToken(token, remoteIp) {
  if (!isTurnstileConfigured()) return { ok: true, skipped: true };
  if (!token || typeof token !== 'string') {
    return { ok: false, error: 'Completa la verificación de seguridad anti-bots.' };
  }
  try {
    const body = new URLSearchParams({
      secret: process.env.TURNSTILE_SECRET_KEY,
      response: token,
      remoteip: remoteIp || ''
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });
    const data = await res.json().catch(() => ({}));
    if (!data.success) {
      return { ok: false, error: 'Verificación anti-bots rechazada. Inténtalo de nuevo.' };
    }
    return { ok: true, skipped: false };
  } catch {
    return { ok: false, error: 'No se pudo validar la verificación anti-bots.' };
  }
}

async function verifyHumanSubmission(req) {
  // 1. Campo honeypot invisible (los humanos nunca lo rellenan; los bots sí)
  const hp = String(req.body?.website_hp || req.body?.company_hp || '').trim();
  if (hp.length > 0) {
    return { ok: false, status: 400, error: 'Solicitud rechazada por el filtro anti-bots.' };
  }
  // 2. Verificación opcional de Cloudflare Turnstile si está activado en Render
  if (isTurnstileConfigured()) {
    const turnstile = await verifyTurnstileToken(req.body?.turnstileToken, getClientIp(req));
    if (!turnstile.ok) {
      return { ok: false, status: 403, error: turnstile.error };
    }
  }
  return { ok: true };
}

module.exports = {
  ADMIN_COOKIE_NAME,
  USER_COOKIE_NAME,
  hashPassword,
  verifyPassword,
  getAdminConfig,
  safeCompareStrings,
  signAdminToken,
  verifyAdminToken,
  signUserToken,
  verifyUserToken,
  setAdminSessionCookie,
  clearAdminSessionCookie,
  setUserSessionCookie,
  clearUserSessionCookie,
  getAdminFromRequest,
  getUserFromRequest,
  generateResetCode,
  hashResetCode,
  getClientIp,
  createRateLimiter,
  securityHeadersMiddleware,
  sameOriginGuard,
  isTurnstileConfigured,
  verifyHumanSubmission
};
