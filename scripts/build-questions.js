'use strict';

/**
 * CCSE Studio — Conversor automático de preguntas brutas a JSON y CSV
 *
 * Uso:
 *   npm run build-questions
 *   node scripts/build-questions.js --input=data/raw/preguntas_ccse_raw.txt
 *
 * Lee data/raw/preguntas_ccse_raw.txt o data/raw/preguntas_ccse_raw.md
 * y genera:
 *   - data/preguntas_ccse.json
 *   - data/preguntas_ccse.csv
 */

const fs = require('fs');
const path = require('path');
const {
  normalizeImagePath,
  findAutoImageForId,
  validateQuestion,
  writeQuestionsArtifacts
} = require('./csv-utils');

const DATA_DIR = path.join(__dirname, '..', 'data');
const RAW_DIR = path.join(DATA_DIR, 'raw');
const EXPLANATIONS_FILE = path.join(DATA_DIR, 'explicaciones_ccse_2026.json');

function loadExplanationsMap() {
  if (!fs.existsSync(EXPLANATIONS_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(EXPLANATIONS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function resolveInputPath() {
  const arg = process.argv.find((a) => a.startsWith('--input='));
  if (arg) {
    const custom = arg.split('=').slice(1).join('=');
    return path.isAbsolute(custom) ? custom : path.resolve(process.cwd(), custom);
  }

  const candidates = [
    path.join(RAW_DIR, 'preguntas_ccse_raw.txt'),
    path.join(RAW_DIR, 'preguntas_ccse_raw.md'),
    path.join(RAW_DIR, 'preguntas_ccse.txt'),
    path.join(RAW_DIR, 'preguntas_ccse.md'),
    path.join(RAW_DIR, 'preguntas_ccse_raw.json')
  ];

  for (const file of candidates) {
    if (fs.existsSync(file)) return file;
  }
  return null;
}

function letterToIndex(token) {
  if (token === null || token === undefined) return null;
  const val = String(token).trim().toLowerCase();
  if (val === 'a' || val === '0') return 0;
  if (val === 'b' || val === '1') return 1;
  if (val === 'c' || val === '2') return 2;
  return null;
}

function inferTareaFromId(id, currentTarea) {
  if (id >= 1000 && id < 6000) {
    const leading = Math.floor(id / 1000);
    if (leading >= 1 && leading <= 5) return leading;
  }
  return currentTarea || 1;
}

function extractAnswerKeySection(rawText) {
  const keySectionRegex = /(?:^|\n)(?:#+\s*)?(?:CLAVE\s+DE\s+RESPUESTAS|HOJA\s+DE\s+RESPUESTAS|RESPUESTAS\s+CORRECTAS|SOLUCIONES|RESPUESTAS)\s*:?\s*\n([\s\S]+)$/i;
  const match = rawText.match(keySectionRegex);
  const answerMap = new Map();

  if (!match) {
    return { mainText: rawText, answerMap };
  }

  const keyBlock = match[1];
  const pairRegex = /\b(\d{1,5})\s*[:.\-\s]\s*([a-cA-C0-2])\b/g;
  let m;
  while ((m = pairRegex.exec(keyBlock)) !== null) {
    const qId = Number(m[1]);
    const idx = letterToIndex(m[2]);
    if (idx !== null) {
      answerMap.set(qId, idx);
    }
  }

  const mainText = rawText.slice(0, match.index);
  return { mainText, answerMap };
}

function stripCorrectMarker(text) {
  let isCorrect = false;
  let cleaned = text.trim();

  const patterns = [
    /^\s*\[\s*x\s*\]\s*/i,
    /\s*\[\s*x\s*\]\s*$/i,
    /\s*\(correcta\)\s*$/i,
    /\s*\[correcta\]\s*$/i,
    /\s*\*+\s*$/,
    /^\s*\*+\s*/
  ];

  for (const rx of patterns) {
    if (rx.test(cleaned)) {
      isCorrect = true;
      cleaned = cleaned.replace(rx, '').trim();
    }
  }

  return { text: cleaned, isCorrect };
}

function parseRawText(rawText) {
  const normalizedText = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const { mainText, answerMap } = extractAnswerKeySection(normalizedText);
  const lines = mainText.split('\n');

  const questions = [];
  let currentTarea = 1;
  let current = null;
  let autoIdCounter = 1;

  function pushCurrent() {
    if (!current) return;
    // Si la pregunta es de 2 opciones (ej. Tarea 2: Verdadero / Falso), eliminar el 3er hueco vacío
    if (current.opciones.length === 3 && current.opciones[0] && current.opciones[1] && !current.opciones[2]) {
      current.opciones = current.opciones.slice(0, 2);
    }
    // Apply answer key fallback if inline/explicit answer missing
    if (current.respuesta_correcta === null && answerMap.has(current.id)) {
      current.respuesta_correcta = answerMap.get(current.id);
    }
    if (!current.imagen) {
      current.imagen = findAutoImageForId(current.id);
    }
    questions.push(current);
    current = null;
  }

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    // Skip empty lines or comments
    if (!line || line.startsWith('# ') || line.startsWith('//')) {
      // Allow Markdown headers that actually denote a Tarea: e.g. "## Tarea 2"
      const mdTarea = line.match(/^#+\s*(?:TAREA|BLOQUE)\s*([1-5])\b/i);
      if (mdTarea) {
        pushCurrent();
        currentTarea = Number(mdTarea[1]);
      }
      continue;
    }

    // Detect Tarea header
    const tareaMatch = line.match(/^(?:\[)?(?:TAREA|BLOQUE)\s*([1-5])(?:\])?(?:\s*[:.\-–].*)?$/i);
    if (tareaMatch) {
      pushCurrent();
      currentTarea = Number(tareaMatch[1]);
      continue;
    }

    // Detect explicit Metadata lines belonging to current question
    if (current) {
      const respMatch = line.match(/^(?:Respuesta(?:\s+correcta)?|Soluci[oó]n|Correcta)\s*[:=]\s*([a-cA-C0-2])/i);
      if (respMatch) {
        current.respuesta_correcta = letterToIndex(respMatch[1]);
        continue;
      }

      const expMatch = line.match(/^(?:Explicaci[oó]n(?:\s+corta)?|Nota|Comentario)\s*[:=]\s*(.+)$/i);
      if (expMatch) {
        current.explicacion_corta = expMatch[1].trim();
        continue;
      }

      const imgMatch = line.match(/^(?:Imagen|Gr[aá]fico|Recurso)\s*[:=]\s*(.+)$/i);
      if (imgMatch) {
        current.imagen = normalizeImagePath(imgMatch[1]);
        continue;
      }

      // Detect Option a) / b) / c) (with optional leading * or [x])
      const optMatch = line.match(/^(\*|\[\s*x\s*\])?\s*([a-cA-C])\s*[).:\-]\s*(.+)$/);
      if (optMatch) {
        const leadingMark = Boolean(optMatch[1]);
        const optIdx = letterToIndex(optMatch[2]);
        const { text: cleanOpt, isCorrect } = stripCorrectMarker(optMatch[3]);
        if (optIdx !== null) {
          current.opciones[optIdx] = cleanOpt;
          if (leadingMark || isCorrect) {
            current.respuesta_correcta = optIdx;
          }
          continue;
        }
      }
    }

    // Detect Question Start: e.g. "1001. ¿Cuál es...?" or "1) ..." or "P042 - ..."
    const qMatch = line.match(/^(?:(?:Pregunta|P)\s*)?(\d{1,5})\s*[).:\-–]\s*(.+)$/i);
    if (qMatch) {
      const parsedId = Number(qMatch[1]);
      const text = qMatch[2].trim();

      // Guard against numbered options inside a question if 1/2/3 used right after a question
      if (current && current.opciones.filter(Boolean).length < 3 && parsedId >= 1 && parsedId <= 3 && !text.includes('?') && current.id > 3) {
        const { text: cleanOpt, isCorrect } = stripCorrectMarker(text);
        current.opciones[parsedId - 1] = cleanOpt;
        if (isCorrect) current.respuesta_correcta = parsedId - 1;
        continue;
      }

      pushCurrent();
      const id = parsedId || autoIdCounter++;
      current = {
        id,
        tarea: inferTareaFromId(id, currentTarea),
        pregunta: text,
        opciones: ['', '', ''],
        respuesta_correcta: null,
        explicacion_corta: '',
        imagen: null
      };
      continue;
    }

    // Continuation of multi-line question text or last option
    if (current) {
      const filledOptions = current.opciones.filter((o) => o !== '').length;
      if (filledOptions === 0) {
        current.pregunta = `${current.pregunta} ${line}`.trim();
      } else {
        const lastIdx = current.opciones.findLastIndex((o) => o !== '');
        if (lastIdx >= 0) {
          const { text: extra, isCorrect } = stripCorrectMarker(line);
          current.opciones[lastIdx] = `${current.opciones[lastIdx]} ${extra}`.trim();
          if (isCorrect) current.respuesta_correcta = lastIdx;
        }
      }
    }
  }

  pushCurrent();
  return questions;
}

function main() {
  const inputPath = resolveInputPath();

  if (!inputPath) {
    console.error('\n❌ No se encontró ningún archivo de entrada en data/raw/.');
    console.error('   Coloca tu archivo con las 300 preguntas en:');
    console.error('   → data/raw/preguntas_ccse_raw.txt  (o .md)');
    console.error('\n   Puedes ver un ejemplo en: data/raw/preguntas_ccse_raw.example.txt');
    console.error('   O probar con: node scripts/build-questions.js --input=data/raw/preguntas_ccse_raw.example.txt\n');
    process.exit(1);
  }

  console.log(`\n📄 Leyendo preguntas desde: ${path.relative(process.cwd(), inputPath)}`);

  let parsed = [];
  if (inputPath.toLowerCase().endsWith('.json')) {
    const rawJson = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
    if (!Array.isArray(rawJson)) {
      console.error('❌ El archivo JSON de entrada debe contener un array de preguntas.');
      process.exit(1);
    }
    parsed = rawJson.map((q, idx) => ({
      id: Number(q.id || idx + 1),
      tarea: Number(q.tarea || inferTareaFromId(Number(q.id || idx + 1), 1)),
      pregunta: String(q.pregunta || '').trim(),
      opciones: Array.isArray(q.opciones) ? q.opciones.map((o) => String(o).trim()) : [],
      respuesta_correcta:
        typeof q.respuesta_correcta === 'number' ? q.respuesta_correcta : letterToIndex(q.respuesta_correcta),
      explicacion_corta: String(q.explicacion_corta || '').trim(),
      imagen: normalizeImagePath(q.imagen) || findAutoImageForId(Number(q.id || idx + 1))
    }));
  } else {
    const content = fs.readFileSync(inputPath, 'utf8');
    parsed = parseRawText(content);
  }

  if (parsed.length === 0) {
    console.error('❌ No se detectó ninguna pregunta en el archivo. Revisa el formato en data/raw/README.md.');
    process.exit(1);
  }

  // Deduplicate by ID (keeping latest), enrich explanations & validate
  const explanationsMap = loadExplanationsMap();
  const seenIds = new Set();
  const validQuestions = [];
  const allErrors = [];

  for (let i = 0; i < parsed.length; i++) {
    const q = parsed[i];
    if (!q.explicacion_corta && explanationsMap[String(q.id)]) {
      q.explicacion_corta = explanationsMap[String(q.id)];
    }
    if (seenIds.has(q.id)) {
      allErrors.push(`Pregunta #${q.id}: ID duplicado en el archivo de entrada.`);
      continue;
    }
    const errs = validateQuestion(q, i);
    if (errs.length > 0) {
      allErrors.push(...errs);
    } else {
      seenIds.add(q.id);
      validQuestions.push(q);
    }
  }

  if (allErrors.length > 0) {
    console.warn(`\n⚠️  Se encontraron ${allErrors.length} avisos/errores de validación:`);
    allErrors.slice(0, 20).forEach((e) => console.warn(`   - ${e}`));
    if (allErrors.length > 20) {
      console.warn(`   ... y ${allErrors.length - 20} más.`);
    }
  }

  if (validQuestions.length === 0) {
    console.error('\n❌ Ninguna pregunta pasó la validación. Corrige los errores indicados arriba.');
    process.exit(1);
  }

  const { jsonPath, csvPath, count } = writeQuestionsArtifacts(validQuestions, DATA_DIR);

  const byTarea = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let withImages = 0;
  for (const q of validQuestions) {
    byTarea[q.tarea]++;
    if (q.imagen) withImages++;
  }

  console.log(`\n✅ Generación completada con éxito (${count} preguntas válidas):`);
  console.log(`   • JSON: ${path.relative(process.cwd(), jsonPath)}`);
  console.log(`   • CSV:  ${path.relative(process.cwd(), csvPath)}`);
  console.log(`   • Distribución por tarea: T1=${byTarea[1]} | T2=${byTarea[2]} | T3=${byTarea[3]} | T4=${byTarea[4]} | T5=${byTarea[5]}`);
  console.log(`   • Con recurso visual vinculado: ${withImages}`);
  console.log('\n👉 Siguiente paso: ejecuta "npm run import-db" para cargar las preguntas en SQLite.\n');
}

main();
