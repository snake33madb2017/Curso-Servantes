'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const { initDb } = require('./db');
const { createApiRouter } = require('./routes');
const { startPushScheduler } = require('./push');
const { verifyStripeSignature } = require('./stripe');
const { restoreUsersFromCloud, syncUserToCloud } = require('./cloud-sync');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const BUNDLED_QUESTIONS_JSON = path.join(__dirname, '..', 'data', 'preguntas_ccse.json');

function ensureDefaultProfile(db) {
  const count = db.prepare('SELECT COUNT(*) as c FROM profiles').get().c;
  if (count === 0) {
    const insert = db.prepare(`
      INSERT INTO profiles (name, avatar, color, daily_goal_questions, notification_time)
      VALUES (?, ?, ?, ?, ?)
    `);
    insert.run('Natalia', 'award', '#1B365D', 10, '17:30');
    insert.run('Marco', 'compass', '#8B2635', 20, '17:45');
  } else {
    db.prepare("UPDATE profiles SET name = 'Natalia' WHERE name = 'Sofía'").run();
    db.prepare("UPDATE profiles SET name = 'Marco' WHERE name = 'Mateo'").run();
    db.prepare("UPDATE profiles SET avatar = 'award', color = '#1B365D' WHERE avatar = '🌟'").run();
    db.prepare("UPDATE profiles SET avatar = 'compass', color = '#8B2635' WHERE avatar = '🧭'").run();
  }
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
  ensureDefaultProfile(db);
  restoreUsersFromCloud(db).catch(() => {});

  const app = express();

  // Webhook oficial de Stripe (debe leer el cuerpo raw antes de express.json)
  app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const sig = req.headers['stripe-signature'];
    if (webhookSecret && !verifyStripeSignature(req.body, sig, webhookSecret)) {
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

  // API REST local
  app.use('/api', createApiRouter(db));

  // Landing de conversión para redes sociales en `/`
  app.get('/', (req, res) => {
    if (req.query.launch || req.query.checkout) {
      const qs = new URLSearchParams(req.query).toString();
      return res.redirect(`/app?${qs}`);
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(PUBLIC_DIR, 'landing.html'));
  });

  // PWA CCSE Studio completa en `/app`
  app.get(['/app', '/app/*'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  // Archivos estáticos de la PWA (sin interceptar `/` con index.html)
  app.use(
    express.static(PUBLIC_DIR, {
      index: false,
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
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
    console.log('  📶 Modo offline:     Service Worker + IndexedDB activos\n');
  });
}

module.exports = { createApp };
