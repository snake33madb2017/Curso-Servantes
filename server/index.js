'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const { initDb } = require('./db');
const { createApiRouter } = require('./routes');
const { createAdminRouter } = require('./admin-routes');
const {
  getAdminConfig,
  securityHeadersMiddleware,
  sameOriginGuard,
  createRateLimiter
} = require('./security');
const { startPushScheduler } = require('./push');
const { verifyStripeSignature } = require('./stripe');
const { restoreUsersFromCloud, syncUserToCloud } = require('./cloud-sync');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const BUNDLED_QUESTIONS_JSON = path.join(__dirname, '..', 'data', 'preguntas_ccse.json');

function cleanupLegacyDemoProfiles(db) {
  // Elimina antiguos perfiles demo sin propietario para que ningún cliente real vea datos de terceros
  db.prepare(
    "DELETE FROM profiles WHERE owner_key IS NULL AND user_id IS NULL AND name IN ('Natalia', 'Marco', 'Sofía', 'Mateo')"
  ).run();
}

function ensureQuestionsLoaded(db) {
  const count = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;
  if (count > 0) return count;

  if (!fs.existsSync(BUNDLED_QUESTIONS_JSON)) {
    return 0;
  }

  try {
    const items = JSON.parse(fs.readFileSync(BUNDLED_QUESTIONS_JSON, 'utf8'));
    if (!Array.isArray(items) || items.length === 0) return 0;

    const upsert = db.prepare(`
      INSERT INTO questions (id, tarea, pregunta, opciones_json, respuesta_correcta, explicacion_corta, imagen, imagen_alt, updated_at)
      VALUES (@id, @tarea, @pregunta, @opciones_json, @respuesta_correcta, @explicacion_corta, @imagen, @imagen_alt, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        tarea = excluded.tarea,
        pregunta = excluded.pregunta,
        opciones_json = excluded.opciones_json,
        respuesta_correcta = excluded.respuesta_correcta,
        explicacion_corta = excluded.explicacion_corta,
        imagen = excluded.imagen,
        imagen_alt = excluded.imagen_alt,
        updated_at = datetime('now')
    `);

    db.transaction((rows) => {
      for (const q of rows) {
        upsert.run({
          id: Number(q.id),
          tarea: Number(q.tarea),
          pregunta: String(q.pregunta || '').trim(),
          opciones_json: JSON.stringify(Array.isArray(q.opciones) ? q.opciones : []),
          respuesta_correcta: Number(q.respuesta_correcta),
          explicacion_corta: String(q.explicacion_corta || '').trim(),
          imagen: q.imagen || null,
          imagen_alt: q.imagen_alt || null
        });
      }
    })(items);

    console.log(`📚 Auto-carga inicial completada: ${items.length} preguntas importadas desde data/preguntas_ccse.json`);
    return items.length;
  } catch (err) {
    console.error('⚠️  Error en la auto-carga inicial de preguntas:', err.message);
    return 0;
  }
}

function createApp() {
  const db = initDb();
  ensureQuestionsLoaded(db);
  cleanupLegacyDemoProfiles(db);
  restoreUsersFromCloud(db).catch(() => {});

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);

  // Webhook oficial de Stripe (debe leer el cuerpo raw antes de express.json)
  app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return res.status(503).send('Webhook Stripe no configurado en el servidor (falta STRIPE_WEBHOOK_SECRET).');
    }
    const sig = req.headers['stripe-signature'];
    if (!verifyStripeSignature(req.body, sig, webhookSecret)) {
      return res.status(400).send('Firma Stripe inválida.');
    }

    try {
      const event = JSON.parse(req.body.toString('utf8'));
      if (event.type === 'checkout.session.completed') {
        const session = event.data?.object || {};
        if (session.payment_status === 'paid') {
          const userId = Number(session.client_reference_id || session.metadata?.user_id || 0);
          const email = String(session.customer_email || session.customer_details?.email || session.metadata?.email || '')
            .trim()
            .toLowerCase();

          let updatedRow = null;
          if (userId) {
            db.prepare('UPDATE users SET is_premium = 1 WHERE id = ?').run(userId);
            updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
          } else if (email) {
            db.prepare('UPDATE users SET is_premium = 1 WHERE email = ?').run(email);
            updatedRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
          }
          if (updatedRow) {
            syncUserToCloud(updatedRow);
            console.log(`💳 Pago 14,99 € confirmado por Stripe Webhook → usuario #${updatedRow.id} desbloqueado.`);
          }
        }
      }
      res.json({ received: true });
    } catch (err) {
      res.status(400).send(`Webhook error: ${err.message}`);
    }
  });

  app.use(express.json({ limit: '2mb' }));

  // Evitar caché agresivo del Service Worker para asegurar actualizaciones limpias
  app.get('/service-worker.js', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(PUBLIC_DIR, 'service-worker.js'));
  });

  app.get('/manifest.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.sendFile(path.join(PUBLIC_DIR, 'manifest.json'));
  });

  // Rate limit global de API + protección anti-CSRF por Origin
  const globalApiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 180,
    keyPrefix: 'api-global',
    message: 'Has superado el límite de peticiones por minuto. Espera unos segundos.'
  });
  app.use('/api', globalApiLimiter, sameOriginGuard);

  // API REST de administración exclusiva (/api/admin) y pública (/api)
  app.use('/api/admin', createAdminRouter(db));
  app.use('/api', createApiRouter(db));

  // Panel CMS / Mesa de Ayuda exclusivo para administrador en `/admin` (no indexable)
  app.get(['/admin', '/admin/*'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
  });

  // Landing de conversión para redes sociales en `/`
  app.get('/', (req, res) => {
    if (req.query.launch || req.query.checkout) {
      const qs = new URLSearchParams(req.query).toString();
      return res.redirect(`/app?${qs}`);
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(PUBLIC_DIR, 'landing.html'));
  });

  // Dossier comercial B2B para Despachos de Extranjería y Gestorías en `/partners`
  app.get(['/partners', '/despachos'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(PUBLIC_DIR, 'partners.html'));
  });

  // Presentación interactiva B2B + grabador de vídeo en `/presentacion-b2b/`
  app.use('/presentacion-b2b', express.static(path.join(__dirname, '..', 'presentacion-b2b'), { index: 'presentacion.html' }));

  // PWA CCSE Studio completa en `/app`
  app.get(['/app', '/app/*'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  // Archivos estáticos de la PWA (sin caché viejo para HTML/JS/CSS para actualizaciones inmediatas)
  app.use(
    express.static(PUBLIC_DIR, {
      index: false,
      maxAge: '1d',
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        }
      }
    })
  );

  // Fallback SPA hacia la PWA
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  return { app, db };
}

if (require.main === module) {
  const { app, db } = createApp();
  startPushScheduler(db);

  const questionCount = db.prepare('SELECT COUNT(*) as c FROM questions').get().c;

  app.listen(PORT, HOST, () => {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║               🇪🇸  CCSE STUDIO — PWA LOCAL              ║');
    console.log('╚════════════════════════════════════════════════════════╝');
    console.log(`  🌐 Servidor activo:  http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    console.log(`  📚 Preguntas en DB:  ${questionCount}`);
    if (questionCount === 0) {
      console.log('  ⚠️  Base de datos vacía. Ejecuta: npm run seed');
    }
    const adminCfg = getAdminConfig();
    console.log(`  📶 Modo offline:     Service Worker + IndexedDB activos`);
    console.log(`  🔐 Panel CMS Admin:  http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/admin`);
    if (!adminCfg.isProductionConfigured) {
      console.log(`     ↳ Credenciales locales (data/admin-local.json): ${adminCfg.email} / ${adminCfg.password}`);
      console.log('     ↳ En Render define ADMIN_EMAIL y ADMIN_PASSWORD en Environment Variables.\n');
    } else {
      console.log(`     ↳ Admin configurado vía variables de entorno (${adminCfg.email}).\n`);
    }
  });
}

module.exports = { createApp };
