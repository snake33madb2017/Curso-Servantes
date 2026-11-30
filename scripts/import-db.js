'use strict';

/**
 * CCSE Studio — Importador de preguntas JSON/CSV a SQLite (data/ccse.db)
 *
 * Uso:
 *   npm run import-db
 *   node scripts/import-db.js --csv
 *   node scripts/import-db.js --replace   (elimina preguntas antiguas que ya no estén en el archivo)
 */

const fs = require('fs');
const path = require('path');
const { initDb, DATA_DIR } = require('../server/db');
const { parseCsv, normalizeImagePath, validateQuestion } = require('./csv-utils');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function loadSourceQuestions() {
  const preferCsv = process.argv.includes('--csv');
  const jsonPath = path.join(DATA_DIR, 'preguntas_ccse.json');
  const csvPath = path.join(DATA_DIR, 'preguntas_ccse.csv');

  if (preferCsv || (!fs.existsSync(jsonPath) && fs.existsSync(csvPath))) {
    if (!fs.existsSync(csvPath)) {
      throw new Error(`No existe el archivo ${csvPath}. Ejecuta primero "npm run build-questions" o "npm run seed".`);
    }
    console.log(`📥 Leyendo archivo CSV: ${path.relative(process.cwd(), csvPath)}`);
    return parseCsv(fs.readFileSync(csvPath, 'utf8'));
  }

  if (!fs.existsSync(jsonPath)) {
    throw new Error(`No existe ${jsonPath} ni ${csvPath}. Ejecuta primero "npm run build-questions" o "npm run seed".`);
  }

  console.log(`📥 Leyendo archivo JSON: ${path.relative(process.cwd(), jsonPath)}`);
  const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  if (!Array.isArray(parsed)) {
    throw new Error('data/preguntas_ccse.json debe contener un array de preguntas.');
  }
  return parsed;
}

function main() {
  const replaceAll = process.argv.includes('--replace');
  let records;

  try {
    records = loadSourceQuestions();
  } catch (err) {
    console.error(`\n❌ ${err.message}\n`);
    process.exit(1);
  }

  const errors = [];
  const valid = [];
  const seenIds = new Set();
  const missingImages = [];

  records.forEach((raw, idx) => {
    const q = {
      id: Number(raw.id),
      tarea: Number(raw.tarea),
      pregunta: typeof raw.pregunta === 'string' ? raw.pregunta.trim() : '',
      opciones: Array.isArray(raw.opciones) ? raw.opciones.map((o) => String(o).trim()) : [],
      respuesta_correcta: Number(raw.respuesta_correcta),
      explicacion_corta: typeof raw.explicacion_corta === 'string' ? raw.explicacion_corta.trim() : '',
      imagen: normalizeImagePath(raw.imagen),
      imagen_alt: typeof raw.imagen_alt === 'string' && raw.imagen_alt.trim() ? raw.imagen_alt.trim() : null
    };

    if (seenIds.has(q.id)) {
      errors.push(`Pregunta #${q.id}: ID duplicado en el origen.`);
      return;
    }

    const qErrors = validateQuestion(q, idx);
    if (qErrors.length > 0) {
      errors.push(...qErrors);
      return;
    }

    if (q.imagen) {
      const fullImgPath = path.join(PUBLIC_DIR, q.imagen);
      if (!fs.existsSync(fullImgPath)) {
        missingImages.push(`Pregunta #${q.id} -> public/${q.imagen}`);
      }
    }

    seenIds.add(q.id);
    valid.push(q);
  });

  if (errors.length > 0) {
    console.error(`\n❌ Validación fallida (${errors.length} errores encontrados):`);
    errors.slice(0, 25).forEach((e) => console.error(`   - ${e}`));
    console.error('\nCorrige el archivo origen antes de importar.\n');
    process.exit(1);
  }

  const db = initDb();

  const upsertStmt = db.prepare(`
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

  const runImport = db.transaction((items) => {
    if (replaceAll && items.length > 0) {
      const placeholders = items.map(() => '?').join(',');
      db.prepare(`DELETE FROM questions WHERE id NOT IN (${placeholders})`).run(...items.map((x) => x.id));
    }
    for (const q of items) {
      upsertStmt.run({
        id: q.id,
        tarea: q.tarea,
        pregunta: q.pregunta,
        opciones_json: JSON.stringify(q.opciones),
        respuesta_correcta: q.respuesta_correcta,
        explicacion_corta: q.explicacion_corta,
        imagen: q.imagen,
        imagen_alt: q.imagen_alt
      });
    }
  });

  runImport(valid);

  const summaryRows = db
    .prepare('SELECT tarea, COUNT(*) as total, SUM(CASE WHEN imagen IS NOT NULL THEN 1 ELSE 0 END) as with_img FROM questions GROUP BY tarea ORDER BY tarea')
    .all();

  const totalDb = db.prepare('SELECT COUNT(*) as total FROM questions').get().total;

  console.log(`\n✅ Importación a SQLite completada (${valid.length} preguntas procesadas, ${totalDb} totales en data/ccse.db):`);
  summaryRows.forEach((r) => {
    console.log(`   • Tarea ${r.tarea}: ${r.total} preguntas (${r.with_img} con recurso visual)`);
  });

  if (missingImages.length > 0) {
    console.warn(`\n⚠️  Aviso: ${missingImages.length} imágenes referenciadas aún no existen en public/images/ccse/:`);
    missingImages.slice(0, 10).forEach((m) => console.warn(`   - ${m}`));
  }

  console.log('');
}

main();
