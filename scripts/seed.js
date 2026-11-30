'use strict';

/**
 * CCSE Studio — Seed inicial con 25 preguntas reales de muestra (5 por cada tarea oficial)
 * + 2 perfiles locales listos para usar.
 *
 * Uso:
 *   npm run seed
 *   node scripts/seed.js --force  (sobrescribe data/preguntas_ccse.json y .csv aunque existan)
 */

const fs = require('fs');
const path = require('path');
const { initDb, DATA_DIR } = require('../server/db');
const { writeQuestionsArtifacts } = require('./csv-utils');

const SAMPLE_QUESTIONS = [
  // ================= TAREA 1: Gobierno, legislación y participación ciudadana =================
  {
    id: 1001,
    tarea: 1,
    pregunta: 'Según la Constitución Española, la forma política del Estado español es la...',
    opciones: ['monarquía parlamentaria.', 'república federal.', 'monarquía absoluta.'],
    respuesta_correcta: 0,
    explicacion_corta: 'El artículo 1.3 de la Constitución de 1978 establece que España es una monarquía parlamentaria.',
    imagen: 'images/ccse/t1-poderes-estado.svg',
    imagen_alt: 'Diagrama esquemático de la monarquía parlamentaria y la separación de poderes en España'
  },
  {
    id: 1002,
    tarea: 1,
    pregunta: '¿Qué institución ejerce el poder legislativo en España?',
    opciones: ['El Gobierno.', 'Las Cortes Generales.', 'El Tribunal Supremo.'],
    respuesta_correcta: 1,
    explicacion_corta: 'Las Cortes Generales (Congreso de los Diputados y Senado) elaboran y aprueban las leyes estatales.',
    imagen: 'images/ccse/t1-poderes-estado.svg',
    imagen_alt: 'Diagrama de los tres poderes del Estado mostrando las Cortes Generales en el poder legislativo'
  },
  {
    id: 1003,
    tarea: 1,
    pregunta: '¿Cuántos diputados integran actualmente el Congreso de los Diputados?',
    opciones: ['250 diputados.', '350 diputados.', '400 diputados.'],
    respuesta_correcta: 1,
    explicacion_corta: 'La Constitución permite entre 300 y 400 diputados, y la Ley Electoral fija el número actual en 350.',
    imagen: null
  },
  {
    id: 1004,
    tarea: 1,
    pregunta: '¿Quién es el Jefe del Estado en España?',
    opciones: ['El Presidente del Gobierno.', 'El Rey.', 'El Presidente del Senado.'],
    respuesta_correcta: 1,
    explicacion_corta: 'El Rey es el Jefe del Estado, símbolo de su unidad y permanencia, y arbitra el funcionamiento regular de las instituciones.',
    imagen: null
  },
  {
    id: 1005,
    tarea: 1,
    pregunta: '¿Cuál es el órgano encargado de velar por el cumplimiento de la Constitución Española?',
    opciones: ['El Tribunal Constitucional.', 'El Consejo de Estado.', 'La Audiencia Nacional.'],
    respuesta_correcta: 0,
    explicacion_corta: 'El Tribunal Constitucional es el intérprete supremo de la Constitución y resuelve recursos de inconstitucionalidad y amparo.',
    imagen: null
  },

  // ================= TAREA 2: Derechos y deberes fundamentales =================
  {
    id: 2001,
    tarea: 2,
    pregunta: 'Según el artículo 12 de la Constitución, los españoles son mayores de edad a los...',
    opciones: ['16 años.', '18 años.', '21 años.'],
    respuesta_correcta: 1,
    explicacion_corta: 'La mayoría de edad legal en España se alcanza al cumplir los 18 años, momento en que también se adquiere el derecho a voto.',
    imagen: 'images/ccse/t2-derechos-constitucion.svg',
    imagen_alt: 'Esquema de los derechos y deberes fundamentales del Título I de la Constitución Española'
  },
  {
    id: 2002,
    tarea: 2,
    pregunta: '¿Cuál es el plazo máximo que puede durar la detención preventiva policial sin pasar a disposición judicial?',
    opciones: ['24 horas.', '48 horas.', '72 horas.'],
    respuesta_correcta: 2,
    explicacion_corta: 'El artículo 17.2 de la Constitución fija en 72 horas el plazo máximo de detención preventiva antes de ser puesto en libertad o ante un juez.',
    imagen: 'images/ccse/t2-derechos-constitucion.svg',
    imagen_alt: 'Esquema de garantías judiciales mostrando el límite de 72 horas de detención preventiva'
  },
  {
    id: 2003,
    tarea: 2,
    pregunta: '¿Qué institución defiende los derechos fundamentales de los ciudadanos frente a la Administración Pública?',
    opciones: ['El Defensor del Pueblo.', 'El Tribunal de Cuentas.', 'El Ministerio de Hacienda.'],
    respuesta_correcta: 0,
    explicacion_corta: 'El Defensor del Pueblo es el alto comisionado de las Cortes Generales para supervisar la Administración y proteger los derechos del Título I.',
    imagen: null
  },
  {
    id: 2004,
    tarea: 2,
    pregunta: 'La Constitución garantiza que todos los españoles son iguales ante la ley, sin discriminación por razón de...',
    opciones: ['nacimiento, raza, sexo, religión u opinión.', 'solamente lugar de nacimiento.', 'nivel de estudios exclusivamente.'],
    respuesta_correcta: 0,
    explicacion_corta: 'El artículo 14 prohíbe cualquier discriminación por nacimiento, raza, sexo, religión, opinión o cualquier otra condición personal o social.',
    imagen: null
  },
  {
    id: 2005,
    tarea: 2,
    pregunta: 'El deber constitucional de contribuir al sostenimiento de los gastos públicos se cumple principalmente mediante...',
    opciones: ['donaciones voluntarias.', 'un sistema tributario justo y progresivo.', 'prestaciones municipales obligatorias.'],
    respuesta_correcta: 1,
    explicacion_corta: 'El artículo 31 establece que todos contribuirán según su capacidad económica mediante un sistema tributario justo inspirado en igualdad y progresividad.',
    imagen: null
  },

  // ================= TAREA 3: Organización territorial y geografía =================
  {
    id: 3001,
    tarea: 3,
    pregunta: '¿Cuántas Comunidades Autónomas y Ciudades Autónomas integran España?',
    opciones: ['15 Comunidades Autónomas y 3 Ciudades Autónomas.', '17 Comunidades Autónomas y 2 Ciudades Autónomas.', '19 Comunidades Autónomas y 1 Ciudad Autónoma.'],
    respuesta_correcta: 1,
    explicacion_corta: 'España se divide en 17 Comunidades Autónomas y 2 Ciudades Autónomas: Ceuta y Melilla, ubicadas en el norte de África.',
    imagen: 'images/ccse/t3-organizacion-territorial.svg',
    imagen_alt: 'Mapa esquemático conceptual original de España con 17 Comunidades Autónomas, 2 Ciudades Autónomas y 50 provincias'
  },
  {
    id: 3002,
    tarea: 3,
    pregunta: '¿En cuántas provincias se organiza territorialmente España?',
    opciones: ['45 provincias.', '50 provincias.', '52 provincias.'],
    respuesta_correcta: 1,
    explicacion_corta: 'El territorio español comprende 50 provincias además de las dos Ciudades Autónomas de Ceuta y Melilla.',
    imagen: 'images/ccse/t3-organizacion-territorial.svg',
    imagen_alt: 'Esquema territorial indicando las 50 provincias españolas'
  },
  {
    id: 3003,
    tarea: 3,
    pregunta: '¿Cuál es el pico más alto de toda España?',
    opciones: ['El Mulhacén, en Granada.', 'El Aneto, en los Pirineos.', 'El Teide, en Tenerife.'],
    respuesta_correcta: 2,
    explicacion_corta: 'El volcán Teide (Islas Canarias) alcanza los 3.715 metros y es el pico más alto de España; el Mulhacén es el más alto de la Península.',
    imagen: null
  },
  {
    id: 3004,
    tarea: 3,
    pregunta: '¿Qué río es el más largo de la Península Ibérica y desemboca en Lisboa?',
    opciones: ['El Ebro.', 'El Tajo.', 'El Guadalquivir.'],
    respuesta_correcta: 1,
    explicacion_corta: 'El río Tajo recorre más de 1.000 km desde la sierra de Albarracín (Teruel) hasta el océano Atlántico en Lisboa.',
    imagen: null
  },
  {
    id: 3005,
    tarea: 3,
    pregunta: '¿Cuál es la capital de la Comunidad Autónoma de Galicia?',
    opciones: ['Vigo.', 'A Coruña.', 'Santiago de Compostela.'],
    respuesta_correcta: 2,
    explicacion_corta: 'Santiago de Compostela es la capital administrativa de Galicia y destino final del Camino de Santiago.',
    imagen: null
  },

  // ================= TAREA 4: Cultura e historia =================
  {
    id: 4001,
    tarea: 4,
    pregunta: '¿Quién es el autor de la novela universal "Don Quijote de la Mancha"?',
    opciones: ['Miguel de Cervantes.', 'Francisco de Quevedo.', 'Benito Pérez Galdós.'],
    respuesta_correcta: 0,
    explicacion_corta: 'Miguel de Cervantes publicó la primera parte en 1605 y la segunda en 1615, dando origen a la novela moderna.',
    imagen: 'images/ccse/t4-linea-tiempo-cultura.svg',
    imagen_alt: 'Línea de tiempo educativa de cultura e historia española destacando El Quijote en 1605'
  },
  {
    id: 4002,
    tarea: 4,
    pregunta: '¿En qué año ingresó España en la Comunidad Económica Europea (actual Unión Europea)?',
    opciones: ['1978.', '1986.', '1992.'],
    respuesta_correcta: 1,
    explicacion_corta: 'España firmó el tratado de adhesión en 1985 y entró oficialmente el 1 de enero de 1986 junto con Portugal.',
    imagen: 'images/ccse/t4-linea-tiempo-cultura.svg',
    imagen_alt: 'Línea de tiempo histórica con el ingreso de España en la UE en 1986'
  },
  {
    id: 4003,
    tarea: 4,
    pregunta: '¿Qué día se celebra la Fiesta Nacional de España?',
    opciones: ['El 6 de diciembre.', 'El 12 de octubre.', 'El 1 de mayo.'],
    respuesta_correcta: 1,
    explicacion_corta: 'El 12 de octubre es la Fiesta Nacional de España; el 6 de diciembre se celebra el Día de la Constitución.',
    imagen: null
  },
  {
    id: 4004,
    tarea: 4,
    pregunta: '¿En qué ciudad se encuentra la famosa Alhambra, declarada Patrimonio de la Humanidad?',
    opciones: ['Córdoba.', 'Sevilla.', 'Granada.'],
    respuesta_correcta: 2,
    explicacion_corta: 'La Alhambra y el Generalife son el gran conjunto palaciego nazarí situado en la ciudad de Granada.',
    imagen: null
  },
  {
    id: 4005,
    tarea: 4,
    pregunta: '¿Qué arquitecto modernista diseñó la Sagrada Familia y el Parque Güell en Barcelona?',
    opciones: ['Antoni Gaudí.', 'Santiago Calatrava.', 'Rafael Moneo.'],
    respuesta_correcta: 0,
    explicacion_corta: 'Antoni Gaudí fue el máximo exponente del modernismo catalán y autor de obras icónicas en Barcelona.',
    imagen: null
  },

  // ================= TAREA 5: Sociedad española =================
  {
    id: 5001,
    tarea: 5,
    pregunta: '¿Cuál es el número gratuito y único de emergencias en toda España y la Unión Europea?',
    opciones: ['091.', '112.', '016.'],
    respuesta_correcta: 1,
    explicacion_corta: 'El 112 atiende cualquier emergencia médica, policial o de bomberos las 24 horas y funciona incluso sin saldo.',
    imagen: 'images/ccse/t5-servicios-sociedad.svg',
    imagen_alt: 'Infografía educativa sobre el teléfono 112, educación obligatoria, padrón y sanidad pública en España'
  },
  {
    id: 5002,
    tarea: 5,
    pregunta: '¿En qué tramo de edad es obligatoria y gratuita la enseñanza básica en España?',
    opciones: ['De los 3 a los 14 años.', 'De los 6 a los 16 años.', 'De los 6 a los 18 años.'],
    respuesta_correcta: 1,
    explicacion_corta: 'La educación obligatoria comprende la Educación Primaria (6 a 12 años) y la ESO (12 a 16 años).',
    imagen: 'images/ccse/t5-servicios-sociedad.svg',
    imagen_alt: 'Infografía mostrando el tramo de educación obligatoria de 6 a 16 años'
  },
  {
    id: 5003,
    tarea: 5,
    pregunta: '¿Dónde debe inscribirse una persona para empadronarse en su lugar de residencia habitual?',
    opciones: ['En el Ayuntamiento de su municipio.', 'En el Ministerio del Interior.', 'En la Seguridad Social.'],
    respuesta_correcta: 0,
    explicacion_corta: 'El Padrón Municipal es gestionado por cada Ayuntamiento y acredita oficialmente el domicilio habitual.',
    imagen: null
  },
  {
    id: 5004,
    tarea: 5,
    pregunta: '¿A partir de qué edad es obligatorio tener el Documento Nacional de Identidad (DNI) para los españoles residentes en España?',
    opciones: ['Desde el nacimiento.', 'A partir de los 14 años.', 'A partir de los 18 años.'],
    respuesta_correcta: 1,
    explicacion_corta: 'El DNI es obligatorio a partir de los 14 años para los ciudadanos españoles residentes en España, aunque puede solicitarse antes.',
    imagen: null
  },
  {
    id: 5005,
    tarea: 5,
    pregunta: '¿Qué número telefónico ofrece atención gratuita y confidencial a víctimas de violencia de género en España?',
    opciones: ['016.', '010.', '060.'],
    respuesta_correcta: 0,
    explicacion_corta: 'El 016 presta asesoramiento y apoyo las 24 horas en más de 50 idiomas y no deja rastro en la factura telefónica.',
    imagen: null
  }
];

function main() {
  const forceArtifacts = process.argv.includes('--force');
  const db = initDb();

  // Upsert sample questions into SQLite
  const upsertQuestion = db.prepare(`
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

  db.transaction((items) => {
    for (const q of items) {
      upsertQuestion.run({
        id: q.id,
        tarea: q.tarea,
        pregunta: q.pregunta,
        opciones_json: JSON.stringify(q.opciones),
        respuesta_correcta: q.respuesta_correcta,
        explicacion_corta: q.explicacion_corta,
        imagen: q.imagen || null,
        imagen_alt: q.imagen_alt || null
      });
    }
  })(SAMPLE_QUESTIONS);

  // Create starter profiles if none exist
  const profileCount = db.prepare('SELECT COUNT(*) as c FROM profiles').get().c;
  if (profileCount === 0) {
    const insertProfile = db.prepare(`
      INSERT INTO profiles (name, avatar, color, daily_goal_questions, notification_time)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertProfile.run('Natalia', 'award', '#1B365D', 10, '17:30');
    insertProfile.run('Marco', 'compass', '#8B2635', 20, '17:45');
    console.log('👥 Perfiles locales iniciales creados: Natalia (Relajado · 10/día) y Marco (Normal · 20/día)');
  }

  // Generate JSON & CSV artifacts if they don't exist yet or --force was passed
  const jsonPath = path.join(DATA_DIR, 'preguntas_ccse.json');
  if (forceArtifacts || !fs.existsSync(jsonPath)) {
    const out = writeQuestionsArtifacts(SAMPLE_QUESTIONS, DATA_DIR);
    console.log(`📦 Archivos de muestra generados: data/preguntas_ccse.json y data/preguntas_ccse.csv (${out.count} preguntas)`);
  } else {
    console.log('ℹ️  Se conservan data/preguntas_ccse.json y .csv existentes (usa --force para regenerar con las 25 de muestra).');
  }

  const total = db.prepare('SELECT COUNT(*) as total FROM questions').get().total;
  console.log(`\n✅ Seed completado: ${SAMPLE_QUESTIONS.length} preguntas de muestra cargadas (5 por tarea). Total en SQLite: ${total}.\n`);
}

main();
