'use strict';

/**
 * CCSE Studio — Generador del banco comercial 100% original (300 preguntas + 300 explicaciones + 13 visuales)
 * Distribuye de forma determinista y equilibrada las posiciones A/B/C para evitar sesgo posicional,
 * genera data/raw/preguntas_ccse_raw.txt sin textos literales de terceros, y deja listo el pipeline.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const RAW_OUT = path.join(DATA_DIR, 'raw', 'preguntas_ccse_raw.txt');
const EXPLANATIONS_FILE = path.join(DATA_DIR, 'explicaciones_ccse_2026.json');

const T1 = require('./original-bank/tarea1');
const T234 = require('./original-bank/tarea234');
const T5 = require('./original-bank/tarea5');

const TAREA_TITLES = {
  1: 'Gobierno, legislación y participación ciudadana',
  2: 'Derechos y deberes fundamentales',
  3: 'Organización territorial y geografía de España',
  4: 'Cultura e historia de España',
  5: 'Sociedad española'
};

const ORIGINAL_VISUAL_RULES = {
  1: [
    ['images/ccse/t1-poderes-estado.svg', ['monarquía parlamentaria', 'cortes generales', 'poder legislativo', 'poder ejecutivo', 'poder judicial', 'jefe del estado', 'jefatura del estado', 'tribunal constitucional', 'tribunal supremo']],
    ['images/ccse/ai-t1-congreso-instituciones.jpg', ['congreso', 'senado', 'constitución', 'gobierno', 'moncloa', 'zarzuela', 'rey', 'elecciones', 'voto', 'votar', 'partido', 'ley', 'diputados', 'ministros', 'presupuestos']],
    ['images/ccse/ai-t1-europa-civica.jpg', ['unión europea', 'europea', 'onu', 'internacional', 'bandera', 'lengua', 'cooficial', 'ayuntamiento', 'alcalde', 'policía', 'guardia civil', 'fuerzas armadas', 'defensor del pueblo', 'instituto', 'academia', 'sede electrónica']]
  ],
  2: [
    ['images/ccse/t2-derechos-constitucion.svg', ['mayoría de edad', 'detención', 'defensor del pueblo', 'impuestos', 'tortura', 'pena de muerte', 'jueces']],
    ['images/ccse/ai-t2-derechos-igualdad.jpg', ['igualdad', 'discrimin', 'libertad', 'huelga', 'religi', 'vivienda', 'salud', 'medio ambiente', 'enseñanza', 'educación', 'seguridad social', 'nacionalidad', 'ciudadano', 'derecho', 'constitución']]
  ],
  3: [
    ['images/ccse/ai-t3-geografia-paisajes.jpg', ['río', 'monte', 'pico', 'teide', 'cordillera', 'pirineos', 'meseta', 'parque nacional', 'mar ', 'océano', 'clima', 'baleares', 'canarias', 'islas', 'montañoso']],
    ['images/ccse/t3-organizacion-territorial.svg', ['comunidad autónoma', 'comunidades autónomas', 'ciudad autónoma', 'ciudades autónomas', 'provincia', 'capital', 'ceuta', 'melilla', 'península']]
  ],
  4: [
    ['images/ccse/ai-t4-fiestas-gastronomia.jpg', ['paella', 'tortilla', 'uvas', 'san juan', 'sanfermines', 'navidad', 'nochebuena', 'villancicos', 'fiesta', 'hogueras', 'cocina', 'cocinero']],
    ['images/ccse/t4-linea-tiempo-cultura.svg', ['quijote', 'cervantes', 'constitución', 'generación del 27', 'garcía lorca', 'fiesta nacional', 'medieval', 'al-ándalus']],
    ['images/ccse/ai-t4-patrimonio-cultura.jpg', ['alhambra', 'mezquita', 'picasso', 'guernica', 'guggenheim', 'cine', 'directora', 'flamenco', 'guitarra', 'música', 'compositor', 'museo', 'patrimonio', 'novela', 'escritor', 'premio', 'tenis', 'fútbol', 'deporte', 'científica', 'bioquímica', 'csic']]
  ],
  5: [
    ['images/ccse/t5-servicios-sociedad.svg', ['112', '016', 'emergencia', 'empadronamiento', 'padrón', 'tarjeta sanitaria', 'dni']],
    ['images/ccse/ai-t5-tramites-movilidad.jpg', ['tie', 'extranjero', 'conducir', 'carné', 'coche', 'automóvil', 'turismo', 'dgt', 'tren', 'cercanías', 'transporte', 'aeropuerto', 'pasaporte', 'registro civil', 'libro de familia', 'ayuntamiento', 'taxi', 'itv', 'puerto']],
    ['images/ccse/ai-t5-sanidad-educacion.jpg', ['médico', 'hospital', 'centro de salud', 'farmacia', 'sanidad', 'escuela', 'escolar', 'colegio', 'universidad', 'eso', 'bachillerato', 'idiomas', 'trabajo', 'trabajar', 'trabajador', 'convenio', 'seguridad social', 'cotizados', 'vivienda', 'horario', 'cenar', 'biblioteca', 'familia', 'impuesto', 'iva', 'renovable']]
  ]
};

function pickVisual(tarea, pregunta, opciones) {
  const rules = ORIGINAL_VISUAL_RULES[tarea] || [];
  const haystack = `${pregunta} ${opciones.join(' ')}`.toLowerCase();
  for (const [img, kws] of rules) {
    if (kws.some((k) => haystack.includes(k))) return img;
  }
  return null;
}

function deterministicShuffle3(id, options, correctIdx) {
  if (options.length !== 3) return { options, correctIdx };
  // 6 permutaciones posibles de [0, 1, 2], seleccionadas de forma determinista por ID
  const perms = [
    [0, 1, 2],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
    [0, 2, 1]
  ];
  const p = perms[(id * 7 + Math.floor(id / 1000)) % perms.length];
  const nextOptions = p.map((oldIdx) => options[oldIdx]);
  const nextCorrect = p.indexOf(correctIdx);
  return { options: nextOptions, correctIdx: nextCorrect };
}

function main() {
  const allRaw = [...T1, ...T234, ...T5].sort((a, b) => a[0] - b[0]);
  const explanations = fs.existsSync(EXPLANATIONS_FILE)
    ? JSON.parse(fs.readFileSync(EXPLANATIONS_FILE, 'utf8'))
    : {};

  if (allRaw.length !== 300) {
    throw new Error(`Se esperaban 300 preguntas originales y se encontraron ${allRaw.length}.`);
  }

  const lines = [
    '# CCSE Studio — Banco Comercial 100% Original (300 preguntas alineadas con el temario CCSE 2026)',
    '# Redacción propia, explicaciones originales y recursos visuales propios (sin textos ni gráficos de terceros).',
    ''
  ];

  const letters = ['a', 'b', 'c'];
  let lastTarea = null;
  const distCorrect = { 0: 0, 1: 0, 2: 0 };
  let visualsCount = 0;

  for (const [id, pregunta, rawOpts, rawCorrect] of allRaw) {
    const tarea = Math.floor(id / 1000);
    if (tarea !== lastTarea) {
      lastTarea = tarea;
      lines.push(`TAREA ${tarea}: ${TAREA_TITLES[tarea]}`);
      lines.push('');
    }

    const { options, correctIdx } =
      tarea === 2 ? { options: rawOpts, correctIdx: rawCorrect } : deterministicShuffle3(id, rawOpts, rawCorrect);

    distCorrect[correctIdx]++;
    lines.push(`${id}. ${pregunta}`);
    options.forEach((opt, idx) => {
      lines.push(`${letters[idx]}) ${opt}${idx === correctIdx ? ' *' : ''}`);
    });

    const exp = explanations[String(id)] || '';
    if (exp) lines.push(`Explicación: ${exp}`);

    const img = pickVisual(tarea, pregunta, options);
    if (img) {
      lines.push(`Imagen: ${img}`);
      visualsCount++;
    }
    lines.push('');
  }

  fs.mkdirSync(path.dirname(RAW_OUT), { recursive: true });
  fs.writeFileSync(RAW_OUT, lines.join('\n'), 'utf8');

  console.log(`\n✅ Banco comercial 100% original generado: ${allRaw.length} preguntas`);
  console.log(`   • Distribución equilibrada de respuestas correctas: A=${distCorrect[0]} | B=${distCorrect[1]} | C=${distCorrect[2]}`);
  console.log(`   • Recursos visuales originales vinculados: ${visualsCount}/300`);
  console.log(`   • Archivo raw: ${path.relative(ROOT, RAW_OUT)}\n`);
}

main();
