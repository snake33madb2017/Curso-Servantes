/**
 * CCSE Studio — Herramientas Avanzadas Offline-First:
 * 1. Modo Audio Manos Libres (Web Speech API es-ES)
 * 2. Mapa Interactivo de España (17 CCAA + 2 Ciudades Autónomas + Reto Visual)
 * 3. Chuleta Express 2026 (Flashcards interactivas de cifras, fechas y teléfonos)
 * 4. Modo Duelo 1 vs 1 local (ej. Natalia vs Marco)
 * 5. Diploma / Informe de Simulacro compartible (Canvas PNG + Web Share API)
 */
(function (global) {
  'use strict';

  const ico = (name, size = 17, cls = '') => global.CCSEIcons.icon(name, size, cls);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ================= DATOS DEL MAPA INTERACTIVO (17 CCAA + 2 CIUDADES AUTÓNOMAS) =================
  // Posición geográfica estructurada en rejilla (col 1..6, row 1..6) para máxima precisión táctil en móvil
  const SPAIN_REGIONS = [
    { id: 'galicia', code: 'GA', name: 'Galicia', capital: 'Santiago de Compostela', provinces: 'A Coruña, Lugo, Ourense, Pontevedra', lang: 'Gallego', fact: 'Destino final del Camino de Santiago.', col: 1, row: 1, tone: '#1E6B52' },
    { id: 'asturias', code: 'AS', name: 'Principado de Asturias', capital: 'Oviedo', provinces: 'Asturias (uniprovincial)', lang: 'Castellano', fact: 'Famosa por la sidra y los Premios Princesa de Asturias.', col: 2, row: 1, tone: '#1E6B52' },
    { id: 'cantabria', code: 'CB', name: 'Cantabria', capital: 'Santander', provinces: 'Cantabria (uniprovincial)', lang: 'Castellano', fact: 'Costa cantábrica y Cuevas de Altamira.', col: 3, row: 1, tone: '#1E6B52' },
    { id: 'pais_vasco', code: 'PV', name: 'País Vasco', capital: 'Vitoria-Gasteiz', provinces: 'Álava, Guipúzcoa, Vizcaya', lang: 'Euskera', fact: 'Policía autonómica: Ertzaintza. Museo Guggenheim en Bilbao.', col: 4, row: 1, tone: '#1B365D' },
    { id: 'navarra', code: 'NC', name: 'Comunidad Foral de Navarra', capital: 'Pamplona', provinces: 'Navarra (uniprovincial)', lang: 'Euskera (zona vascófona)', fact: 'Sanfermines el 7 de julio y Policía Foral.', col: 5, row: 1, tone: '#1B365D' },

    { id: 'cyl', code: 'CL', name: 'Castilla y León', capital: 'Valladolid (sede)', provinces: 'Ávila, Burgos, León, Palencia, Salamanca, Segovia, Soria, Valladolid, Zamora', lang: 'Castellano', fact: 'La comunidad autónoma más extensa de España (9 provincias).', col: 2, row: 2, tone: '#A67C2E' },
    { id: 'rioja', code: 'RI', name: 'La Rioja', capital: 'Logroño', provinces: 'La Rioja (uniprovincial)', lang: 'Castellano', fact: 'Célebre por su tradición vitivinícola junto al Ebro.', col: 3, row: 2, tone: '#8B2635' },
    { id: 'aragon', code: 'AR', name: 'Aragón', capital: 'Zaragoza', provinces: 'Huesca, Teruel, Zaragoza', lang: 'Castellano', fact: 'Alberga el monte Aneto (Pirineos) y el Parque Nacional de Ordesa.', col: 4, row: 2, tone: '#A67C2E' },
    { id: 'cataluna', code: 'CT', name: 'Cataluña', capital: 'Barcelona', provinces: 'Barcelona, Girona, Lleida, Tarragona', lang: 'Catalán y aranés (Valle de Arán)', fact: 'Mossos d’Esquadra, Sagrada Familia, Parque de Aigüestortes y cava.', col: 5, row: 2, tone: '#8B2635' },

    { id: 'extremadura', code: 'EX', name: 'Extremadura', capital: 'Mérida', provinces: 'Cáceres, Badajoz', lang: 'Castellano', fact: 'Parque Nacional de Monfragüe (Cáceres) y teatro romano de Mérida.', col: 1, row: 3, tone: '#1E6B52' },
    { id: 'madrid', code: 'MD', name: 'Comunidad de Madrid', capital: 'Madrid', provinces: 'Madrid (uniprovincial)', lang: 'Castellano', fact: 'Capital del Estado, Museo Reina Sofía (Guernica) y clima continental.', col: 2, row: 3, tone: '#1B365D' },
    { id: 'clm', code: 'CM', name: 'Castilla-La Mancha', capital: 'Toledo', provinces: 'Albacete, Ciudad Real, Cuenca, Guadalajara, Toledo', lang: 'Castellano', fact: 'Tierra de Don Quijote de la Mancha en la Meseta Central.', col: 3, row: 3, tone: '#A67C2E' },
    { id: 'valencia', code: 'VC', name: 'Comunidad Valenciana', capital: 'Valencia', provinces: 'Alicante, Castellón, Valencia', lang: 'Valenciano', fact: 'Cuna de la paella, las Fallas y río Júcar hacia el Mediterráneo.', col: 4, row: 3, tone: '#5B3765' },
    { id: 'baleares', code: 'IB', name: 'Islas Baleares', capital: 'Palma', provinces: 'Illes Balears (Consejos Insulares)', lang: 'Catalán', fact: 'Archipiélago en el mar Mediterráneo (Mallorca, Menorca, Ibiza, Formentera).', col: 6, row: 3, tone: '#2B5B84' },

    { id: 'andalucia', code: 'AN', name: 'Andalucía', capital: 'Sevilla', provinces: 'Almería, Cádiz, Córdoba, Granada, Huelva, Jaén, Málaga, Sevilla', lang: 'Castellano', fact: 'Comunidad más poblada. Alhambra, Mezquita, Guadalquivir y aceite de oliva.', col: 2, row: 4, tone: '#1E6B52' },
    { id: 'murcia', code: 'MC', name: 'Región de Murcia', capital: 'Murcia', provinces: 'Murcia (uniprovincial)', lang: 'Castellano', fact: 'Huerta mediterránea y tierra natal del tenista Carlos Alcaraz.', col: 4, row: 4, tone: '#8B2635' },

    { id: 'canarias', code: 'CN', name: 'Canarias', capital: 'Las Palmas de G.C. y S.C. de Tenerife', provinces: 'Las Palmas, S.C. de Tenerife (Cabildos)', lang: 'Castellano', fact: 'Clima subtropical, volcán Teide y una hora menos que la Península.', col: 1, row: 5, tone: '#2B5B84' },
    { id: 'ceuta', code: 'CE', name: 'Ceuta (Ciudad Autónoma)', capital: 'Ceuta', provinces: 'Ciudad Autónoma (Norte de África)', lang: 'Castellano', fact: 'Una de las dos Ciudades Autónomas de España en el norte de África.', col: 3, row: 5, tone: '#334155' },
    { id: 'melilla', code: 'ML', name: 'Melilla (Ciudad Autónoma)', capital: 'Melilla', provinces: 'Ciudad Autónoma (Norte de África)', lang: 'Castellano', fact: 'Segunda Ciudad Autónoma española situada en el norte de África.', col: 4, row: 5, tone: '#334155' }
  ];

  // ================= DATOS DE CHULETA EXPRESS 2026 (FLASHCARDS DE ALTA RETENCIÓN) =================
  const CHULETA_CARDS = [
    { cat: 'Fechas', front: '6 de diciembre de 1978', back: 'Aprobación en referéndum de la Constitución Española vigente (Día de la Constitución).' },
    { cat: 'Fechas', front: '12 de octubre', back: 'Fiesta Nacional de España en todo el territorio.' },
    { cat: 'Fechas', front: '1 de enero de 1986', back: 'Ingreso oficial de España en la Comunidad Económica Europea (actual UE). Euro desde 2002.' },
    { cat: 'Fechas', front: '19 de junio de 2014', back: 'Proclamación de Felipe VI como Rey de España (Jefe del Estado).' },
    { cat: 'Fechas', front: '7 de julio · 23-24 de junio', back: '7 de julio: Sanfermines (Pamplona). Noche del 23 al 24 de junio: Hogueras de San Juan.' },
    { cat: 'Fechas', front: '24 y 31 de diciembre', back: '24 dic: Nochebuena (villancicos). 31 dic: Nochevieja (12 uvas a medianoche).' },

    { cat: 'Cifras y Edades', front: '17 CCAA · 2 Ciudades · 50 Provincias', back: '17 Comunidades Autónomas, 2 Ciudades Autónomas (Ceuta y Melilla) y 50 provincias.' },
    { cat: 'Cifras y Edades', front: '350 Diputados · 2 Cámaras', back: 'Las Cortes Generales son bicamerales: Congreso (350 diputados) + Senado (representación territorial).' },
    { cat: 'Cifras y Edades', front: '500 000 firmas', back: 'Mínimo obligatorio para presentar una Iniciativa Legislativa Popular (proposición de ley ciudadana).' },
    { cat: 'Cifras y Edades', front: '14 · 16 · 18 · 25 años', back: '14: DNI obligatorio. 16: edad mínima para trabajar, EOI y fin de ESO. 18: voto y carné B. 25: acceso universitario sin Bachillerato.' },
    { cat: 'Cifras y Edades', front: '6 a 16 años (Educación)', back: 'Enseñanza básica obligatoria y gratuita: Primaria (6–12) y ESO (12–16).' },
    { cat: 'Cifras y Edades', front: '19 semanas · 3 hijos · 2 años TSE', back: 'Permiso maternidad/paternidad: 19 semanas. Familia numerosa: 3 hijos. Tarjeta Sanitaria Europea: 2 años.' },
    { cat: 'Cifras y Edades', front: '120 km/h · 0,5 g/l · ITV', back: 'Límite en autopista: 120 km/h. Tasa alcohol general: 0,5 g/l. Cinturón obligatorio en todos los asientos.' },
    { cat: 'Cifras y Edades', front: '49 millones de habitantes', back: 'Población aproximada de España. Andalucía es la comunidad más poblada.' },

    { cat: 'Teléfonos y Trámites', front: '112 · 016 · 060', back: '112: Emergencias únicas UE (24h). 016: Violencia de género (24h, sin rastro). 060: Información Administración General.' },
    { cat: 'Teléfonos y Trámites', front: 'TIE · Padrón · Registro Civil', back: 'TIE: residencia legal extranjeros. Padrón: Ayuntamiento (certifica domicilio). Registro electrónico sustituye al Libro de Familia.' },
    { cat: 'Teléfonos y Trámites', front: 'DNI/Pasaporte · DGT · Centro de Salud', back: 'DNI y Pasaporte: Comisaría de Policía Nacional. Carné conducir: DGT. Tarjeta Sanitaria y médico de familia: Centro de Salud.' },
    { cat: 'Teléfonos y Trámites', front: 'IVA vs IRPF · BOE', back: 'IVA = impuesto indirecto (consumo). Agencia Tributaria recauda impuestos. Las leyes estatales se publican en el BOE.' },

    { cat: 'Instituciones', front: 'Moncloa vs Zarzuela', back: 'Palacio de la Moncloa: reside el Presidente del Gobierno. Palacio de la Zarzuela: reside el Rey.' },
    { cat: 'Instituciones', front: 'Cabildos vs Consejos Insulares vs Diputaciones', back: 'Canarias = Cabildos. Baleares = Consejos Insulares. Península = Diputaciones Provinciales.' },
    { cat: 'Instituciones', front: 'Policías de España', back: 'Estatal: Policía Nacional (pasaportes) y Guardia Civil (carreteras/costas). Autonómicas: Mossos (CAT), Ertzaintza (PV), Policía Foral (NAV). Urbana: Policía Local.' },
    { cat: 'Instituciones', front: 'Defensor del Pueblo · Tribunal de Cuentas', back: 'Ambos dependen de las Cortes Generales. Defensor: quejas de españoles y extranjeros. Cuentas: control financiero.' },
    { cat: 'Instituciones', front: '3.ª Autoridad del Estado', back: '1.º Rey, 2.º Presidente del Gobierno, 3.º Presidente del Congreso de los Diputados.' },

    { cat: 'Cultura y Territorio', front: 'Ríos clave: Ebro, Júcar y Guadalquivir', back: 'Ebro y Júcar desembocan en el Mediterráneo. Guadalquivir desemboca en el Atlántico. Aneto está en los Pirineos.' },
    { cat: 'Cultura y Territorio', front: 'Museos y Patrimonio', back: 'Guernica (Picasso): Museo Reina Sofía (Madrid). Guggenheim: Bilbao. Alhambra: Granada. Mezquita: Córdoba.' },
    { cat: 'Cultura y Territorio', front: 'Premios y Figuras clave', back: 'Premio Cervantes: escritores. Premios Goya: cine. Clara Campoamor: voto femenino. Margarita Salas: ciencia. CSIC: investigación.' }
  ];

  // ================= ESTADO INTERNO DE HERRAMIENTAS =================
  const toolsState = {
    activeTool: 'audio', // 'audio' | 'map' | 'chuleta' | 'duel'
    // Audio
    audioQuestions: [],
    audioIndex: 0,
    audioPlaying: false,
    audioPhase: 'idle', // 'question' | 'pause' | 'answer' | 'idle'
    audioTarea: 0,
    audioRate: 1.0,
    audioPauseSec: 4,
    audioCountdown: 0,
    audioTimer: null,
    // Map
    mapMode: 'explore', // 'explore' | 'quiz'
    selectedRegionId: 'madrid',
    mapQuizTarget: null,
    mapQuizPrompt: '',
    mapQuizScore: 0,
    mapQuizTotal: 0,
    mapQuizFeedback: null,
    // Chuleta
    chuletaCategory: 'Todas',
    chuletaQuery: '',
    chuletaIndex: 0,
    chuletaFlipped: false,
    chuletaKnown: new Set(),
    // Duel
    duel: null
  };

  function stopAudioPlayback() {
    toolsState.audioPlaying = false;
    toolsState.audioPhase = 'idle';
    if (toolsState.audioTimer) {
      clearInterval(toolsState.audioTimer);
      toolsState.audioTimer = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function pickSpanishVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    return (
      voices.find((v) => /es-ES/i.test(v.lang)) ||
      voices.find((v) => /^es/i.test(v.lang)) ||
      null
    );
  }

  function speakText(text, rate, onEnd) {
    if (!('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickSpanishVoice();
    if (voice) utter.voice = voice;
    utter.lang = 'es-ES';
    utter.rate = rate;
    utter.onend = () => {
      if (toolsState.audioPlaying && onEnd) onEnd();
    };
    utter.onerror = () => {
      if (toolsState.audioPlaying && onEnd) onEnd();
    };
    window.speechSynthesis.speak(utter);
  }

  // ================= RENDER PRINCIPAL DE LA PESTAÑA HERRAMIENTAS =================
  function renderToolsView(container, ctx) {
    const isPremium = ctx.isPremium();

    container.innerHTML = `
      <div class="card" style="padding:14px 16px;">
        <div class="tools-tabs" role="tablist" aria-label="Herramientas de estudio avanzado">
          <button class="tools-tab ${toolsState.activeTool === 'audio' ? 'active' : ''}" data-tool="audio" role="tab">
            ${ico('headphones', 16)} <span>Modo Audio</span>
          </button>
          <button class="tools-tab ${toolsState.activeTool === 'map' ? 'active' : ''}" data-tool="map" role="tab">
            ${ico('mapPin', 16)} <span>Mapa España</span>
          </button>
          <button class="tools-tab ${toolsState.activeTool === 'chuleta' ? 'active' : ''}" data-tool="chuleta" role="tab">
            ${ico('layers', 16)} <span>Chuleta Express</span>
          </button>
          <button class="tools-tab ${toolsState.activeTool === 'duel' ? 'active' : ''}" data-tool="duel" role="tab">
            ${ico('users', 16)} <span>Duelo 1 vs 1</span>
          </button>
        </div>
      </div>

      <div id="tools-stage" class="section-gap"></div>
    `;

    container.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (toolsState.activeTool === 'audio' && btn.dataset.tool !== 'audio') {
          stopAudioPlayback();
        }
        toolsState.activeTool = btn.dataset.tool;
        renderToolsView(container, ctx);
      });
    });

    const stage = document.getElementById('tools-stage');
    if (toolsState.activeTool === 'audio') renderAudioStudio(stage, ctx, isPremium);
    else if (toolsState.activeTool === 'map') renderInteractiveMap(stage, ctx);
    else if (toolsState.activeTool === 'chuleta') renderChuletaExpress(stage);
    else if (toolsState.activeTool === 'duel') renderDuelStudio(stage, ctx, isPremium);
  }

  // ================= 1. MODO AUDIO MANOS LIBRES =================
  async function loadAudioQuestions(ctx) {
    let qs = await global.OfflineDB.getAllQuestions();
    if (!qs || qs.length === 0) {
      try {
        const res = await ctx.apiFetch('/api/questions');
        qs = res.questions || [];
      } catch {
        qs = [];
      }
    }
    if (toolsState.audioTarea > 0) {
      qs = qs.filter((q) => q.tarea === toolsState.audioTarea);
    }
    // Usuarios gratuitos escuchan las 5 primeras de muestra; Premium las 300 completas
    if (!ctx.isPremium()) {
      qs = qs.slice(0, 5);
    }
    toolsState.audioQuestions = qs;
    if (toolsState.audioIndex >= qs.length) toolsState.audioIndex = 0;
  }

  async function renderAudioStudio(stage, ctx, isPremium) {
    await loadAudioQuestions(ctx);
    const qs = toolsState.audioQuestions;
    const q = qs[toolsState.audioIndex] || null;
    const supported = 'speechSynthesis' in window;

    const phaseLabel =
      toolsState.audioPhase === 'question'
        ? 'Leyendo pregunta...'
        : toolsState.audioPhase === 'pause'
        ? `Piensa tu respuesta (${toolsState.audioCountdown}s)...`
        : toolsState.audioPhase === 'answer'
        ? 'Respuesta correcta y explicación'
        : 'Listo para reproducir';

    stage.innerHTML = `
      <div class="card">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('headphones', 18)} Modo Audio Manos Libres</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
              Escucha preguntas y explicaciones en español mientras viajas (100% offline, sin consumo de datos).
            </p>
          </div>
          <span class="badge ${isPremium ? 'badge-success' : 'badge-amber'}">
            ${isPremium ? `${qs.length} preguntas` : 'Muestra gratuita (5 preg.)'}
          </span>
        </div>

        ${
          !supported
            ? `<p class="muted">Tu navegador no admite síntesis de voz (Web Speech API). Prueba en Chrome, Edge o Safari.</p>`
            : `
          <div class="audio-controls-row">
            <label class="audio-select-wrap">
              <span>Temario</span>
              <select id="audio-tarea-sel" class="form-input">
                <option value="0" ${toolsState.audioTarea === 0 ? 'selected' : ''}>Todas las tareas</option>
                <option value="1" ${toolsState.audioTarea === 1 ? 'selected' : ''}>Tarea 1 · Gobierno</option>
                <option value="2" ${toolsState.audioTarea === 2 ? 'selected' : ''}>Tarea 2 · Derechos (V/F)</option>
                <option value="3" ${toolsState.audioTarea === 3 ? 'selected' : ''}>Tarea 3 · Territorio</option>
                <option value="4" ${toolsState.audioTarea === 4 ? 'selected' : ''}>Tarea 4 · Cultura</option>
                <option value="5" ${toolsState.audioTarea === 5 ? 'selected' : ''}>Tarea 5 · Sociedad</option>
              </select>
            </label>
            <label class="audio-select-wrap">
              <span>Velocidad</span>
              <select id="audio-rate-sel" class="form-input">
                <option value="0.9" ${toolsState.audioRate === 0.9 ? 'selected' : ''}>0.9x (Pausada)</option>
                <option value="1" ${toolsState.audioRate === 1 ? 'selected' : ''}>1.0x (Normal)</option>
                <option value="1.15" ${toolsState.audioRate === 1.15 ? 'selected' : ''}>1.15x (Ágil)</option>
              </select>
            </label>
            <label class="audio-select-wrap">
              <span>Pausa</span>
              <select id="audio-pause-sel" class="form-input">
                <option value="3" ${toolsState.audioPauseSec === 3 ? 'selected' : ''}>3 s</option>
                <option value="4" ${toolsState.audioPauseSec === 4 ? 'selected' : ''}>4 s</option>
                <option value="6" ${toolsState.audioPauseSec === 6 ? 'selected' : ''}>6 s</option>
              </select>
            </label>
          </div>

          ${
            q
              ? `
            <div class="audio-player-card">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                <span class="badge badge-primary">Pregunta ${toolsState.audioIndex + 1} de ${qs.length} · T${q.tarea} (#${q.id})</span>
                <span class="badge ${toolsState.audioPlaying ? 'badge-success' : 'badge-neutral'}" id="audio-phase-badge">${phaseLabel}</span>
              </div>

              <h3 style="margin:0 0 12px; font-size:1.05rem; line-height:1.4;">${esc(q.pregunta)}</h3>

              <div class="audio-answer-reveal ${toolsState.audioPhase === 'answer' || !toolsState.audioPlaying ? 'visible' : ''}">
                <div style="font-size:0.86rem; font-weight:800; color:var(--success-dark); margin-bottom:4px;">
                  Respuesta correcta: ${esc(q.opciones[q.respuesta_correcta])}
                </div>
                ${q.explicacion_corta ? `<div class="muted" style="font-size:0.83rem;">${esc(q.explicacion_corta)}</div>` : ''}
              </div>

              <div class="audio-transport">
                <button class="btn btn-secondary btn-sm" id="btn-audio-prev" aria-label="Anterior">${ico('skipBack', 16)}</button>
                <button class="btn btn-primary" id="btn-audio-toggle" style="min-width:168px;">
                  ${toolsState.audioPlaying ? `${ico('pause', 16)} Pausar audio` : `${ico('play', 16)} Escuchar sesión`}
                </button>
                <button class="btn btn-secondary btn-sm" id="btn-audio-next" aria-label="Siguiente">${ico('skipForward', 16)}</button>
              </div>
            </div>
          `
              : `<p class="muted">No hay preguntas en caché para reproducir.</p>`
          }
          ${
            !isPremium
              ? `<div style="margin-top:12px; text-align:center;">
                   <button class="btn btn-secondary btn-sm" id="btn-audio-unlock">${ico('lock', 14)} Desbloquear las 300 preguntas en Modo Audio (14,99 €)</button>
                 </div>`
              : ''
          }
        `
        }
      </div>
    `;

    if (!supported) return;

    function playCurrentAudioItem() {
      const current = toolsState.audioQuestions[toolsState.audioIndex];
      if (!current || !toolsState.audioPlaying) return;

      toolsState.audioPhase = 'question';
      renderAudioStudio(stage, ctx, isPremium);

      const optsText = current.opciones.length === 2
        ? '¿Verdadero o falso?'
        : '';

      speakText(`${current.pregunta}. ${optsText}`, toolsState.audioRate, () => {
        if (!toolsState.audioPlaying) return;
        toolsState.audioPhase = 'pause';
        toolsState.audioCountdown = toolsState.audioPauseSec;
        renderAudioStudio(stage, ctx, isPremium);

        if (toolsState.audioTimer) clearInterval(toolsState.audioTimer);
        toolsState.audioTimer = setInterval(() => {
          if (!toolsState.audioPlaying) {
            clearInterval(toolsState.audioTimer);
            return;
          }
          toolsState.audioCountdown--;
          const badge = document.getElementById('audio-phase-badge');
          if (badge) badge.textContent = `Piensa tu respuesta (${Math.max(0, toolsState.audioCountdown)}s)...`;

          if (toolsState.audioCountdown <= 0) {
            clearInterval(toolsState.audioTimer);
            toolsState.audioTimer = null;
            toolsState.audioPhase = 'answer';
            renderAudioStudio(stage, ctx, isPremium);

            const ansTxt = `Respuesta correcta: ${current.opciones[current.respuesta_correcta]}. ${current.explicacion_corta || ''}`;
            speakText(ansTxt, toolsState.audioRate, () => {
              if (!toolsState.audioPlaying) return;
              if (toolsState.audioIndex + 1 < toolsState.audioQuestions.length) {
                toolsState.audioIndex++;
                playCurrentAudioItem();
              } else {
                stopAudioPlayback();
                ctx.showToast('Sesión de audio completada.', 'success');
                renderAudioStudio(stage, ctx, isPremium);
              }
            });
          }
        }, 1000);
      });
    }

    document.getElementById('audio-tarea-sel').addEventListener('change', (e) => {
      stopAudioPlayback();
      toolsState.audioTarea = Number(e.target.value);
      toolsState.audioIndex = 0;
      renderAudioStudio(stage, ctx, isPremium);
    });
    document.getElementById('audio-rate-sel').addEventListener('change', (e) => {
      toolsState.audioRate = Number(e.target.value);
    });
    document.getElementById('audio-pause-sel').addEventListener('change', (e) => {
      toolsState.audioPauseSec = Number(e.target.value);
    });

    const toggleBtn = document.getElementById('btn-audio-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        if (toolsState.audioPlaying) {
          stopAudioPlayback();
          renderAudioStudio(stage, ctx, isPremium);
        } else {
          toolsState.audioPlaying = true;
          playCurrentAudioItem();
        }
      });
    }
    const prevBtn = document.getElementById('btn-audio-prev');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        const wasPlaying = toolsState.audioPlaying;
        stopAudioPlayback();
        toolsState.audioIndex = (toolsState.audioIndex - 1 + qs.length) % qs.length;
        if (wasPlaying) {
          toolsState.audioPlaying = true;
          playCurrentAudioItem();
        } else {
          renderAudioStudio(stage, ctx, isPremium);
        }
      });
    }
    const nextBtn = document.getElementById('btn-audio-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const wasPlaying = toolsState.audioPlaying;
        stopAudioPlayback();
        toolsState.audioIndex = (toolsState.audioIndex + 1) % qs.length;
        if (wasPlaying) {
          toolsState.audioPlaying = true;
          playCurrentAudioItem();
        } else {
          renderAudioStudio(stage, ctx, isPremium);
        }
      });
    }
    const unlockBtn = document.getElementById('btn-audio-unlock');
    if (unlockBtn) unlockBtn.addEventListener('click', () => ctx.openPaywall('upgrade'));
  }

  // ================= 2. MAPA INTERACTIVO DE ESPAÑA (TAREA 3) =================
  function nextMapQuizQuestion() {
    const target = SPAIN_REGIONS[Math.floor(Math.random() * SPAIN_REGIONS.length)];
    const types = [
      `Pulsa sobre: ${target.name}`,
      `¿Qué territorio tiene como capital ${target.capital}?`,
      `Ubica el territorio con: ${target.provinces.split(',').slice(0, 2).join(', ')}`
    ];
    toolsState.mapQuizTarget = target;
    toolsState.mapQuizPrompt = types[Math.floor(Math.random() * types.length)];
    toolsState.mapQuizFeedback = null;
  }

  function renderInteractiveMap(stage, ctx) {
    if (toolsState.mapMode === 'quiz' && !toolsState.mapQuizTarget) {
      nextMapQuizQuestion();
    }
    const selected = SPAIN_REGIONS.find((r) => r.id === toolsState.selectedRegionId) || SPAIN_REGIONS[0];

    stage.innerHTML = `
      <div class="card">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('mapPin', 18)} Mapa Interactivo de España (Tarea 3)</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
              17 Comunidades Autónomas y 2 Ciudades Autónomas. Toca cada territorio para estudiar o ponte a prueba.
            </p>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm ${toolsState.mapMode === 'explore' ? 'btn-primary' : 'btn-secondary'}" id="btn-map-explore">Explorar</button>
            <button class="btn btn-sm ${toolsState.mapMode === 'quiz' ? 'btn-primary' : 'btn-secondary'}" id="btn-map-quiz">Reto visual</button>
          </div>
        </div>

        ${
          toolsState.mapMode === 'quiz'
            ? `
          <div class="map-quiz-banner ${toolsState.mapQuizFeedback ? (toolsState.mapQuizFeedback.ok ? 'ok' : 'fail') : ''}">
            <div>
              <div style="font-size:0.74rem; font-weight:800; text-transform:uppercase; letter-spacing:0.04em; opacity:0.8;">
                Reto de Geografía · Puntuación: ${toolsState.mapQuizScore}/${toolsState.mapQuizTotal}
              </div>
              <div style="font-size:0.98rem; font-weight:800; margin-top:2px;">
                ${esc(toolsState.mapQuizFeedback ? toolsState.mapQuizFeedback.msg : toolsState.mapQuizPrompt)}
              </div>
            </div>
            <button class="btn btn-secondary btn-sm" id="btn-map-next-q">Siguiente ${ico('arrowRight', 14)}</button>
          </div>
        `
            : ''
        }

        <div class="spain-cartogram" role="grid" aria-label="Mapa esquemático interactivo de España">
          ${SPAIN_REGIONS.map((r) => {
            const isSelected = toolsState.mapMode === 'explore' && r.id === selected.id;
            const isCorrectFlash = toolsState.mapQuizFeedback && r.id === toolsState.mapQuizTarget?.id;
            const isWrongFlash =
              toolsState.mapQuizFeedback &&
              !toolsState.mapQuizFeedback.ok &&
              r.id === toolsState.mapQuizFeedback.clickedId;
            return `
              <button
                type="button"
                class="region-tile ${isSelected ? 'selected' : ''} ${isCorrectFlash ? 'quiz-ok' : ''} ${isWrongFlash ? 'quiz-fail' : ''}"
                style="grid-column:${r.col}; grid-row:${r.row}; --tile-tone:${r.tone};"
                data-region="${r.id}"
                title="${esc(r.name)}"
              >
                <span class="region-code">${r.code}</span>
                <span class="region-short">${esc(r.name.replace('Comunidad Foral de ', '').replace('Comunidad de ', '').replace('Principado de ', '').replace('Región de ', '').replace(' (Ciudad Autónoma)', ''))}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${
          toolsState.mapMode === 'explore'
            ? `
          <div class="region-detail-card">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
              <div>
                <span class="badge badge-primary">${selected.code}</span>
                <h3 style="margin:6px 0 2px; font-size:1.05rem;">${esc(selected.name)}</h3>
              </div>
              <button class="btn btn-secondary btn-sm" id="btn-map-practice-t3">Practicar preguntas de Tarea 3</button>
            </div>
            <div class="region-detail-grid">
              <div><span class="muted">Capital:</span> <strong>${esc(selected.capital)}</strong></div>
              <div><span class="muted">Lengua cooficial:</span> <strong>${esc(selected.lang)}</strong></div>
              <div style="grid-column:1 / -1;"><span class="muted">Provincias / Ámbito:</span> <strong>${esc(selected.provinces)}</strong></div>
              <div style="grid-column:1 / -1;" class="muted">${ico('info', 13)} ${esc(selected.fact)}</div>
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;

    document.getElementById('btn-map-explore').addEventListener('click', () => {
      toolsState.mapMode = 'explore';
      renderInteractiveMap(stage, ctx);
    });
    document.getElementById('btn-map-quiz').addEventListener('click', () => {
      toolsState.mapMode = 'quiz';
      nextMapQuizQuestion();
      renderInteractiveMap(stage, ctx);
    });
    const nextQBtn = document.getElementById('btn-map-next-q');
    if (nextQBtn) {
      nextQBtn.addEventListener('click', () => {
        nextMapQuizQuestion();
        renderInteractiveMap(stage, ctx);
      });
    }
    const pracBtn = document.getElementById('btn-map-practice-t3');
    if (pracBtn) pracBtn.addEventListener('click', () => ctx.startSession('tarea', 3));

    stage.querySelectorAll('[data-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clickedId = btn.dataset.region;
        if (toolsState.mapMode === 'explore') {
          toolsState.selectedRegionId = clickedId;
          renderInteractiveMap(stage, ctx);
        } else {
          if (toolsState.mapQuizFeedback) {
            nextMapQuizQuestion();
            renderInteractiveMap(stage, ctx);
            return;
          }
          const target = toolsState.mapQuizTarget;
          const ok = clickedId === target.id;
          toolsState.mapQuizTotal++;
          if (ok) toolsState.mapQuizScore++;
          toolsState.mapQuizFeedback = {
            ok,
            clickedId,
            msg: ok
              ? `Correcto: ${target.name} (Capital: ${target.capital}).`
              : `No exactamente. La respuesta correcta era ${target.name} (${target.capital}), marcada en verde.`
          };
          renderInteractiveMap(stage, ctx);
        }
      });
    });
  }

  // ================= 3. CHULETA EXPRESS 2026 (FLASHCARDS + BUSCADOR) =================
  function renderChuletaExpress(stage) {
    const categories = ['Todas', 'Fechas', 'Cifras y Edades', 'Teléfonos y Trámites', 'Instituciones', 'Cultura y Territorio'];
    const query = toolsState.chuletaQuery.trim().toLowerCase();
    const filtered = CHULETA_CARDS.filter((c) => {
      const catOk = toolsState.chuletaCategory === 'Todas' || c.cat === toolsState.chuletaCategory;
      const qOk = !query || c.front.toLowerCase().includes(query) || c.back.toLowerCase().includes(query);
      return catOk && qOk;
    });

    if (toolsState.chuletaIndex >= filtered.length) toolsState.chuletaIndex = 0;
    const card = filtered[toolsState.chuletaIndex] || null;

    stage.innerHTML = `
      <div class="card">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('layers', 18)} Chuleta Express 2026</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
              Tarjetas interactivas con las cifras, fechas, teléfonos e instituciones clave que más se preguntan.
            </p>
          </div>
          <span class="badge badge-success">${toolsState.chuletaKnown.size}/${CHULETA_CARDS.length} dominadas</span>
        </div>

        <div style="position:relative; margin-bottom:10px;">
          <input type="search" id="chuleta-search" class="form-input" placeholder="Buscar fecha, teléfono o dato (ej. 1978, 016, 350, Cabildos...)" value="${esc(toolsState.chuletaQuery)}" />
        </div>

        <div class="time-chips" style="margin-top:0;">
          ${categories
            .map(
              (cat) => `
              <button class="time-chip ${toolsState.chuletaCategory === cat ? 'active' : ''}" data-ccat="${esc(cat)}">${esc(cat)}</button>
            `
            )
            .join('')}
        </div>

        ${
          card
            ? `
          <button type="button" class="flashcard ${toolsState.chuletaFlipped ? 'is-flipped' : ''}" id="btn-flip-flashcard" aria-label="Voltear tarjeta de estudio">
            <div class="flashcard-meta">
              <span class="badge badge-primary">${esc(card.cat)}</span>
              <span class="muted" style="font-size:0.78rem; font-weight:700;">Tarjeta ${toolsState.chuletaIndex + 1} / ${filtered.length}</span>
            </div>
            <div class="flashcard-body">
              ${
                toolsState.chuletaFlipped
                  ? `<div class="flashcard-answer">${esc(card.back)}</div>`
                  : `<div class="flashcard-question">${esc(card.front)}</div>`
              }
            </div>
            <div class="flashcard-hint">
              ${toolsState.chuletaFlipped ? 'Toca para volver al frente' : 'Toca la tarjeta para ver la explicación'}
            </div>
          </button>

          <div class="flashcard-actions">
            <button class="btn btn-secondary btn-sm" id="btn-fc-prev">${ico('arrowLeft', 15)} Anterior</button>
            <button class="btn btn-success btn-sm" id="btn-fc-known">${ico('check', 15)} La sé</button>
            <button class="btn btn-secondary btn-sm" id="btn-fc-next">Siguiente ${ico('arrowRight', 15)}</button>
          </div>
        `
            : `<p class="muted">No se encontraron tarjetas para "${esc(toolsState.chuletaQuery)}".</p>`
        }
      </div>
    `;

    const searchInput = document.getElementById('chuleta-search');
    searchInput.addEventListener('input', (e) => {
      toolsState.chuletaQuery = e.target.value;
      toolsState.chuletaIndex = 0;
      toolsState.chuletaFlipped = false;
      renderChuletaExpress(stage);
      const ref = document.getElementById('chuleta-search');
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    });

    stage.querySelectorAll('[data-ccat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        toolsState.chuletaCategory = btn.dataset.ccat;
        toolsState.chuletaIndex = 0;
        toolsState.chuletaFlipped = false;
        renderChuletaExpress(stage);
      });
    });

    if (card) {
      document.getElementById('btn-flip-flashcard').addEventListener('click', () => {
        toolsState.chuletaFlipped = !toolsState.chuletaFlipped;
        renderChuletaExpress(stage);
      });
      document.getElementById('btn-fc-prev').addEventListener('click', () => {
        toolsState.chuletaIndex = (toolsState.chuletaIndex - 1 + filtered.length) % filtered.length;
        toolsState.chuletaFlipped = false;
        renderChuletaExpress(stage);
      });
      document.getElementById('btn-fc-next').addEventListener('click', () => {
        toolsState.chuletaIndex = (toolsState.chuletaIndex + 1) % filtered.length;
        toolsState.chuletaFlipped = false;
        renderChuletaExpress(stage);
      });
      document.getElementById('btn-fc-known').addEventListener('click', () => {
        toolsState.chuletaKnown.add(card.front);
        toolsState.chuletaIndex = (toolsState.chuletaIndex + 1) % filtered.length;
        toolsState.chuletaFlipped = false;
        renderChuletaExpress(stage);
      });
    }
  }

  // ================= 4. MODO DUELO 1 VS 1 LOCAL =================
  function renderDuelStudio(stage, ctx, isPremium) {
    const profiles = ctx.getProfiles() || [];
    const p1Default = profiles[0]?.name && profiles[0].name !== 'Invitado' ? profiles[0].name : 'Jugador 1';
    const p2Default = profiles[1]?.name || 'Jugador 2';

    if (!toolsState.duel) {
      stage.innerHTML = `
        <div class="card">
          <div class="section-header">
            <div>
              <h2 class="section-title">${ico('users', 18)} Duelo Local 1 vs 1</h2>
              <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
                Dos participantes responden por turnos exactamente las mismas 10 preguntas en el mismo dispositivo.
              </p>
            </div>
            <span class="badge badge-primary">10 preguntas · Mismo banco</span>
          </div>

          <div class="form-grid-2" style="margin-bottom:14px;">
            <div class="form-row">
              <label for="duel-p1" style="font-weight:700; font-size:0.84rem;">Jugador 1</label>
              <input id="duel-p1" class="form-input" type="text" maxlength="24" value="${esc(p1Default)}" />
            </div>
            <div class="form-row">
              <label for="duel-p2" style="font-weight:700; font-size:0.84rem;">Jugador 2</label>
              <input id="duel-p2" class="form-input" type="text" maxlength="24" value="${esc(p2Default)}" />
            </div>
          </div>

          <button class="btn btn-primary btn-lg" id="btn-start-duel">
            ${ico('bolt', 17)} Iniciar Duelo de 10 preguntas
          </button>
        </div>
      `;

      document.getElementById('btn-start-duel').addEventListener('click', async () => {
        if (!isPremium) {
          ctx.openPaywall('upgrade');
          return;
        }
        const p1 = document.getElementById('duel-p1').value.trim() || p1Default;
        const p2 = document.getElementById('duel-p2').value.trim() || p2Default;
        let pool = await global.OfflineDB.getAllQuestions();
        if (!pool || pool.length < 10) {
          const res = await ctx.apiFetch('/api/questions');
          pool = res.questions || [];
        }
        const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 10);
        toolsState.duel = {
          players: [
            { name: p1, score: 0, seconds: 0 },
            { name: p2, score: 0, seconds: 0 }
          ],
          questions: shuffled,
          turn: 0, // 0 = P1, 1 = P2
          phase: 'playing', // 'playing' | 'handoff' | 'results'
          qIndex: 0,
          turnStartedAt: Date.now()
        };
        renderDuelStudio(stage, ctx, isPremium);
      });
      return;
    }

    const d = toolsState.duel;

    if (d.phase === 'handoff') {
      stage.innerHTML = `
        <div class="card summary-hero">
          <span class="badge badge-primary" style="margin-bottom:10px;">Cambio de turno</span>
          <h2 class="hero-greeting">Turno de ${esc(d.players[0].name)} finalizado</h2>
          <p class="hero-sub" style="margin-bottom:18px;">
            Pasa el dispositivo a <strong>${esc(d.players[1].name)}</strong> para responder las mismas 10 preguntas. La puntuación se revelará al finalizar ambos turnos.
          </p>
          <button class="btn btn-primary btn-lg" id="btn-duel-start-p2">
            Comenzar turno de ${esc(d.players[1].name)} ${ico('arrowRight', 16)}
          </button>
        </div>
      `;
      document.getElementById('btn-duel-start-p2').addEventListener('click', () => {
        d.turn = 1;
        d.qIndex = 0;
        d.phase = 'playing';
        d.turnStartedAt = Date.now();
        renderDuelStudio(stage, ctx, isPremium);
      });
      return;
    }

    if (d.phase === 'results') {
      const [p1, p2] = d.players;
      let winnerMsg = 'Empate técnico';
      if (p1.score > p2.score || (p1.score === p2.score && p1.seconds < p2.seconds)) {
        winnerMsg = `Victoria para ${p1.name}`;
      } else if (p2.score > p1.score || (p2.score === p1.score && p2.seconds < p1.seconds)) {
        winnerMsg = `Victoria para ${p2.name}`;
      }

      stage.innerHTML = `
        <div class="card summary-hero">
          <span class="badge badge-success" style="margin-bottom:10px;">${ico('award', 13)} Resultado del Duelo</span>
          <h2 class="hero-greeting">${esc(winnerMsg)}</h2>
          <div class="form-grid-2" style="margin:18px 0;">
            <div class="kpi-card">
              <div class="kpi-label">${esc(p1.name)}</div>
              <div class="kpi-value" style="justify-content:center; color:var(--primary);">${p1.score} / 10</div>
              <div class="muted" style="font-size:0.78rem;">Tiempo: ${p1.seconds}s</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">${esc(p2.name)}</div>
              <div class="kpi-value" style="justify-content:center; color:var(--accent);">${p2.score} / 10</div>
              <div class="muted" style="font-size:0.78rem;">Tiempo: ${p2.seconds}s</div>
            </div>
          </div>
          <button class="btn btn-primary" id="btn-duel-reset">${ico('refresh', 16)} Nuevo duelo</button>
        </div>
      `;
      document.getElementById('btn-duel-reset').addEventListener('click', () => {
        toolsState.duel = null;
        renderDuelStudio(stage, ctx, isPremium);
      });
      return;
    }

    // Playing phase
    const currentPlayer = d.players[d.turn];
    const q = d.questions[d.qIndex];
    const letters = ['A', 'B', 'C'];

    stage.innerHTML = `
      <div class="card">
        <div class="section-header">
          <span class="badge badge-primary">Turno de ${esc(currentPlayer.name)}</span>
          <span class="muted" style="font-size:0.82rem; font-weight:700;">Pregunta ${d.qIndex + 1} / ${d.questions.length}</span>
        </div>
        <h3 style="margin:0 0 14px; font-size:1.05rem;">${esc(q.pregunta)}</h3>
        <div class="options-list">
          ${q.opciones
            .map(
              (opt, idx) => `
              <button type="button" class="option-btn" data-duel-opt="${idx}">
                <span class="option-key">${letters[idx]}</span>
                <span>${esc(opt)}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    `;

    stage.querySelectorAll('[data-duel-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = Number(btn.dataset.duelOpt);
        if (chosen === q.respuesta_correcta) currentPlayer.score++;
        if (d.qIndex + 1 < d.questions.length) {
          d.qIndex++;
        } else {
          currentPlayer.seconds = Math.max(1, Math.round((Date.now() - d.turnStartedAt) / 1000));
          d.phase = d.turn === 0 ? 'handoff' : 'results';
        }
        renderDuelStudio(stage, ctx, isPremium);
      });
    });
  }

  // ================= 5. DIPLOMA / INFORME DE SIMULACRO COMPARTIBLE (CANVAS PNG) =================
  async function shareOrDownloadDiploma({ profileName, correctAnswers, totalQuestions, passed, durationSeconds, breakdown }) {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');

    // Fondo ejecutivo
    ctx.fillStyle = '#F5F7FA';
    ctx.fillRect(0, 0, 1200, 630);

    // Marco interior
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3;
    ctx.fillRect(28, 28, 1144, 574);
    ctx.strokeRect(28, 28, 1144, 574);

    // Banda superior Azul Marino
    ctx.fillStyle = '#1B365D';
    ctx.fillRect(28, 28, 1144, 126);

    // Acento dorado
    ctx.fillStyle = '#C5A059';
    ctx.fillRect(28, 154, 1144, 6);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px system-ui, Segoe UI, sans-serif';
    ctx.fillText('CCSE STUDIO · INFORME DE SIMULACRO', 74, 88);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 20px system-ui, Segoe UI, sans-serif';
    const todayStr = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
    ctx.fillText(`Preparación Examen CCSE 2026 · ${todayStr}`, 74, 124);

    // Insignia APTO / NO APTO
    const badgeColor = passed ? '#1E6B52' : '#B42336';
    const pct = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;
    ctx.fillStyle = badgeColor;
    ctx.fillRect(74, 200, 220, 48);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px system-ui, Segoe UI, sans-serif';
    ctx.fillText(passed ? 'RESULTADO: APTO' : 'EN PREPARACIÓN', 92, 231);

    // Nombre y puntuación principal
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 42px system-ui, Segoe UI, sans-serif';
    ctx.fillText(profileName || 'Estudiante CCSE', 74, 306);

    ctx.fillStyle = badgeColor;
    ctx.font = '900 76px system-ui, Segoe UI, sans-serif';
    ctx.fillText(`${correctAnswers}/${totalQuestions}`, 74, 404);

    ctx.fillStyle = '#475569';
    ctx.font = '700 24px system-ui, Segoe UI, sans-serif';
    const mins = Math.floor((durationSeconds || 0) / 60);
    const secs = String((durationSeconds || 0) % 60).padStart(2, '0');
    ctx.fillText(`${pct}% de acierto · Duración ${mins}:${secs} min`, 74, 452);

    // Desglose por las 5 tareas a la derecha
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 22px system-ui, Segoe UI, sans-serif';
    ctx.fillText('Desglose por tareas oficiales', 580, 232);

    const names = {
      1: 'T1 · Gobierno y legislación',
      2: 'T2 · Derechos y deberes',
      3: 'T3 · Territorio y geografía',
      4: 'T4 · Cultura e historia',
      5: 'T5 · Sociedad española'
    };

    const items = Array.isArray(breakdown) && breakdown.length > 0
      ? breakdown
      : [1, 2, 3, 4, 5].map((t) => ({ tarea: t, total: 5, correct: 0 }));

    items.forEach((b, i) => {
      const y = 278 + i * 56;
      const bPct = b.total > 0 ? b.correct / b.total : 0;
      ctx.fillStyle = '#334155';
      ctx.font = '700 18px system-ui, Segoe UI, sans-serif';
      ctx.fillText(names[b.tarea] || `Tarea ${b.tarea}`, 580, y);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 18px system-ui, Segoe UI, sans-serif';
      ctx.fillText(`${b.correct}/${b.total}`, 1070, y);

      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(580, y + 10, 540, 12);
      ctx.fillStyle = bPct >= 0.6 ? '#1E6B52' : '#B42336';
      ctx.fillRect(580, y + 10, Math.round(540 * bPct), 12);
    });

    // Pie legal de independencia
    ctx.fillStyle = '#64748B';
    ctx.font = '600 14px system-ui, Segoe UI, sans-serif';
    ctx.fillText(
      'CCSE Studio · Herramienta educativa independiente de estudio y apoyo. No afiliada al Instituto Cervantes.',
      74,
      574
    );

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const fileName = `ccse-studio-simulacro-${correctAnswers}de${totalQuestions}.png`;

    if (blob && navigator.canShare && navigator.share) {
      try {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `Simulacro CCSE Studio: ${correctAnswers}/${totalQuestions}`,
            text: `He conseguido ${correctAnswers}/${totalQuestions} (${pct}%) en mi simulacro de CCSE Studio.`,
            files: [file]
          });
          return 'shared';
        }
      } catch {
        /* Si el usuario cancela o falla Share, ofrecer descarga directa */
      }
    }

    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return 'downloaded';
    }
    return 'failed';
  }

  function setActiveTool(toolId) {
    if (['audio', 'map', 'chuleta', 'duel'].includes(toolId)) {
      toolsState.activeTool = toolId;
    }
  }

  global.CCSEExtras = {
    renderToolsView,
    setActiveTool,
    stopAudioPlayback,
    shareOrDownloadDiploma
  };
})(window);
