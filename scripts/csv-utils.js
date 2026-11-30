'use strict';

const fs = require('fs');
const path = require('path');

const IMAGES_DIR = path.join(__dirname, '..', 'public', 'images', 'ccse');
const SUPPORTED_IMG_EXTS = ['.svg', '.webp', '.png', '.jpg', '.jpeg'];

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function questionsToCsv(questions) {
  const headers = [
    'id',
    'tarea',
    'pregunta',
    'opcion_a',
    'opcion_b',
    'opcion_c',
    'respuesta_correcta',
    'explicacion_corta',
    'imagen'
  ];

  const lines = [headers.join(',')];
  for (const q of questions) {
    const row = [
      q.id,
      q.tarea,
      q.pregunta,
      q.opciones[0] ?? '',
      q.opciones[1] ?? '',
      q.opciones[2] ?? '',
      q.respuesta_correcta,
      q.explicacion_corta ?? '',
      q.imagen ?? ''
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }
  // UTF-8 BOM para abrir correctamente con acentos en Microsoft Excel
  return '\uFEFF' + lines.join('\n') + '\n';
}

function parseCsv(csvContent) {
  const clean = csvContent.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (nonEmpty.length < 2) return [];

  const headers = nonEmpty[0].map((h) => h.trim().toLowerCase());
  const records = [];

  for (let i = 1; i < nonEmpty.length; i++) {
    const values = nonEmpty[i];
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (values[idx] ?? '').trim();
    });

    let opciones = [];
    if (obj.opciones) {
      try {
        const parsed = JSON.parse(obj.opciones);
        if (Array.isArray(parsed)) opciones = parsed.map((s) => String(s).trim());
      } catch {
        opciones = obj.opciones.split('|').map((s) => s.trim());
      }
    } else {
      opciones = [obj.opcion_a || '', obj.opcion_b || ''];
      if (obj.opcion_c) opciones.push(obj.opcion_c);
    }

    records.push({
      id: Number(obj.id),
      tarea: Number(obj.tarea),
      pregunta: obj.pregunta || '',
      opciones,
      respuesta_correcta: Number(obj.respuesta_correcta),
      explicacion_corta: obj.explicacion_corta || '',
      imagen: obj.imagen ? normalizeImagePath(obj.imagen) : null
    });
  }

  return records;
}

function normalizeImagePath(img) {
  if (!img) return null;
  let cleaned = String(img).trim().replace(/\\/g, '/');
  if (!cleaned || cleaned.toLowerCase() === 'null' || cleaned.toLowerCase() === 'none') {
    return null;
  }
  cleaned = cleaned.replace(/^\/+/, '').replace(/^public\//i, '');
  if (!cleaned.startsWith('images/')) {
    cleaned = `images/ccse/${cleaned}`;
  }
  return cleaned;
}

function findAutoImageForId(id) {
  if (!fs.existsSync(IMAGES_DIR)) return null;
  const padded = String(id).padStart(3, '0');
  const candidates = [`p${padded}`, `p${id}`, `q${padded}`, `q${id}`, `${id}`];
  for (const base of candidates) {
    for (const ext of SUPPORTED_IMG_EXTS) {
      const fullPath = path.join(IMAGES_DIR, `${base}${ext}`);
      if (fs.existsSync(fullPath)) {
        return `images/ccse/${base}${ext}`;
      }
    }
  }
  return null;
}

function validateQuestion(q, idx = 0) {
  const errors = [];
  const label = q && q.id ? `Pregunta #${q.id}` : `Registro índice ${idx}`;

  if (!q || typeof q !== 'object') {
    return [`${label}: el registro no es un objeto válido.`];
  }
  if (!Number.isInteger(q.id) || q.id <= 0) {
    errors.push(`${label}: "id" debe ser un entero positivo (recibido: ${q.id}).`);
  }
  if (!Number.isInteger(q.tarea) || q.tarea < 1 || q.tarea > 5) {
    errors.push(`${label}: "tarea" debe estar entre 1 y 5 (recibido: ${q.tarea}).`);
  }
  if (typeof q.pregunta !== 'string' || q.pregunta.trim().length < 5) {
    errors.push(`${label}: "pregunta" está vacía o es demasiado corta.`);
  }
  if (!Array.isArray(q.opciones) || (q.opciones.length !== 2 && q.opciones.length !== 3)) {
    errors.push(`${label}: "opciones" debe tener 2 opciones (Verdadero/Falso) o 3 opciones.`);
  } else {
    q.opciones.forEach((opt, i) => {
      if (typeof opt !== 'string' || opt.trim().length === 0) {
        errors.push(`${label}: la opción ${i} está vacía.`);
      }
    });
  }
  const maxIdx = Array.isArray(q.opciones) ? q.opciones.length - 1 : 2;
  if (!Number.isInteger(q.respuesta_correcta) || q.respuesta_correcta < 0 || q.respuesta_correcta > maxIdx) {
    errors.push(`${label}: "respuesta_correcta" debe estar entre 0 y ${maxIdx} (recibido: ${q.respuesta_correcta}).`);
  }
  if (q.imagen !== null && q.imagen !== undefined && typeof q.imagen !== 'string') {
    errors.push(`${label}: "imagen" debe ser una ruta relativa (string) o null.`);
  }

  return errors;
}

function writeQuestionsArtifacts(questions, dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const jsonPath = path.join(dataDir, 'preguntas_ccse.json');
  const csvPath = path.join(dataDir, 'preguntas_ccse.csv');

  const normalized = questions.map((q) => ({
    id: Number(q.id),
    tarea: Number(q.tarea),
    pregunta: String(q.pregunta).trim(),
    opciones: q.opciones.map((o) => String(o).trim()),
    respuesta_correcta: Number(q.respuesta_correcta),
    explicacion_corta: String(q.explicacion_corta || '').trim(),
    imagen: normalizeImagePath(q.imagen)
  }));

  fs.writeFileSync(jsonPath, JSON.stringify(normalized, null, 2) + '\n', 'utf8');
  fs.writeFileSync(csvPath, questionsToCsv(normalized), 'utf8');

  return { jsonPath, csvPath, count: normalized.length };
}

module.exports = {
  IMAGES_DIR,
  SUPPORTED_IMG_EXTS,
  questionsToCsv,
  parseCsv,
  normalizeImagePath,
  findAutoImageForId,
  validateQuestion,
  writeQuestionsArtifacts
};
