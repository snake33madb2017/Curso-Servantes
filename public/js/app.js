/**
 * CCSE Studio — Frontend PWA Principal (Offline-First + Diseño Institucional + Web Push)
 */
(function () {
  'use strict';

  const AVATARS = CCSEIcons.AVATAR_KEYS;
  const COLORS = ['#1B365D', '#8B2635', '#1E6B52', '#5B3765', '#A67C2E', '#334155'];
  const PUSH_TIME_PRESETS = ['17:00', '17:15', '17:30', '17:45', '18:00'];
  const ico = (name, size = 17, cls = '') => CCSEIcons.icon(name, size, cls);

  const FREE_QUESTION_LIMIT = 5;

  // Almacenamiento seguro con fallback en memoria para modo Incógnito o WebViews con cookies bloqueadas
  const memStorage = new Map();
  const safeStorage = {
    getItem(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memStorage.has(key) ? memStorage.get(key) : null;
      }
    },
    setItem(key, val) {
      const str = String(val);
      memStorage.set(key, str);
      try {
        window.localStorage.setItem(key, str);
      } catch {
        /* Fallback en memoria ya guardado */
      }
    },
    removeItem(key) {
      memStorage.delete(key);
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* Ignorar si storage está bloqueado */
      }
    }
  };

  // Preguntas express 100% originales para el reto interactivo en vivo de la portada
  const HOME_TEASER_QUESTIONS = [
    {
      tarea: 'Tarea 1 · Gobierno y Leyes',
      color: '#1B365D',
      colorSoft: '#EDF2F8',
      image: '/images/ccse/ai-t1-congreso-instituciones.jpg',
      imageAlt: 'Ilustración editorial del Congreso de los Diputados y las instituciones constitucionales de España',
      pregunta: '¿Qué forma política establece la Constitución de 1978 para el Estado español?',
      opciones: ['República parlamentaria', 'Monarquía parlamentaria', 'Monarquía federal'],
      correcta: 1,
      explicacion: 'El artículo 1.3 de la Constitución española define la forma política del Estado como una Monarquía parlamentaria.'
    },
    {
      tarea: 'Tarea 3 · Territorio y Geografía',
      color: '#1E6B52',
      colorSoft: '#EBF5F0',
      image: '/images/ccse/ai-t3-geografia-paisajes.jpg',
      imageAlt: 'Ilustración editorial de la geografía y relieves emblemáticos de España',
      pregunta: '¿Cuántas comunidades autónomas y ciudades autónomas componen la organización territorial de España?',
      opciones: ['17 comunidades autónomas y 2 ciudades autónomas', '15 comunidades autónomas y 3 ciudades autónomas', '19 comunidades autónomas y 1 ciudad autónoma'],
      correcta: 0,
      explicacion: 'España está organizada en 17 comunidades autónomas y 2 ciudades autónomas (Ceuta y Melilla), además de 50 provincias.'
    },
    {
      tarea: 'Tarea 5 · Sociedad y Trámites',
      color: '#334155',
      colorSoft: '#F1F5F9',
      image: '/images/ccse/ai-t5-tramites-movilidad.jpg',
      imageAlt: 'Ilustración editorial sobre trámites ciudadanos y servicios públicos en España',
      pregunta: '¿Cuál es el número de teléfono gratuito y sin rastro en la factura para atención a víctimas de violencia de género?',
      opciones: ['060', '016', '091'],
      correcta: 1,
      explicacion: 'El 016 funciona las 24 horas en todo el país, es gratuito y no deja rastro en la factura telefónica (aunque conviene borrarlo del registro de llamadas).'
    },
    {
      tarea: 'Tarea 4 · Cultura e Historia',
      color: '#8B2635',
      colorSoft: '#F9ECEE',
      image: '/images/ccse/ai-t4-patrimonio-cultura.jpg',
      imageAlt: 'Ilustración editorial del patrimonio artístico y cultural español',
      pregunta: '¿En qué museo de Madrid se expone el cuadro «Guernica» de Pablo Picasso?',
      opciones: ['Museo del Prado', 'Museo Nacional Centro de Arte Reina Sofía', 'Museo Thyssen-Bornemisza'],
      correcta: 1,
      explicacion: 'El «Guernica» (1937), obra universal de Pablo Picasso, forma parte de la colección permanente del Museo Reina Sofía en Madrid.'
    },
    {
      tarea: 'Tarea 2 · Derechos y Deberes',
      color: '#A67C2E',
      colorSoft: '#FBF5EA',
      image: '/images/ccse/ai-t2-derechos-igualdad.jpg',
      imageAlt: 'Ilustración editorial sobre derechos fundamentales y convivencia ciudadana',
      pregunta: '¿Qué edades comprende la enseñanza básica obligatoria y gratuita en España?',
      opciones: ['De los 3 a los 14 años', 'De los 6 a los 16 años', 'De los 6 a los 18 años'],
      correcta: 1,
      explicacion: 'La educación básica obligatoria y gratuita abarca de los 6 a los 16 años: Educación Primaria (6–12) y Educación Secundaria Obligatoria, ESO (12–16).'
    },
    {
      tarea: 'Tarea 1 · Europa e Instituciones',
      color: '#1B365D',
      colorSoft: '#EDF2F8',
      image: '/images/ccse/ai-t1-europa-civica.jpg',
      imageAlt: 'Ilustración editorial de la integración de España en la Unión Europea',
      pregunta: '¿En qué año ingresó oficialmente España en la Comunidad Económica Europea (actual Unión Europea)?',
      opciones: ['1978', '1986', '1992'],
      correcta: 1,
      explicacion: 'España se incorporó formalmente a la CEE el 1 de enero de 1986, tras la firma del Tratado de Adhesión en junio de 1985.'
    }
  ];

  const state = {
    online: navigator.onLine,
    config: null,
    profiles: [],
    activeProfileId: null,
    user: null, // Cuenta registrada en tabla SQLite `users`
    dashboard: null,
    currentView: 'home',
    cachedQuestionCount: 0,
    cachedImageCount: 0,
    pendingSyncCount: 0,
    deferredInstallPrompt: null,
    swRegistration: null,
    lightboxZoomLevel: 0, // 0 = fit, 1 = 150%, 2 = 220%
    pendingPaywallResume: null,
    partner: null, // Co-branding B2B activo (despacho de extranjería)
    homeTeaserIdx: 0,
    homeTeaserSelected: null,
    session: null
  };

  function getDeviceOwnerKey() {
    let key = safeStorage.getItem('ccse_device_owner_key');
    if (!key) {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        key = window.crypto.randomUUID();
      } else {
        key = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      }
      safeStorage.setItem('ccse_device_owner_key', key);
    }
    return key;
  }

  function formatDays(n) {
    const num = Number(n) || 0;
    return `${num} ${num === 1 ? 'día' : 'días'}`;
  }

  function isPremiumUser() {
    if (state.user && state.user.is_premium) return true;
    if (!state.user && safeStorage.getItem('ccse_local_premium') === '1') return true;
    return false;
  }

  function getFreeQuestionsUsed() {
    if (state.user) return Number(state.user.preguntas_gratis_usadas || 0);
    return Number(safeStorage.getItem('ccse_guest_free_used') || 0);
  }

  function saveUserCache(user) {
    state.user = user || null;
    if (user) {
      safeStorage.setItem('ccse_user_id', String(user.id));
      safeStorage.setItem('ccse_user_cache', JSON.stringify(user));
      safeStorage.setItem('ccse_guest_free_used', String(user.preguntas_gratis_usadas || 0));
      if (user.is_premium) safeStorage.setItem('ccse_local_premium', '1');
    } else {
      safeStorage.removeItem('ccse_user_id');
      safeStorage.removeItem('ccse_user_cache');
    }
  }

  async function loadSavedUser() {
    const cachedRaw = safeStorage.getItem('ccse_user_cache');
    if (cachedRaw) {
      try {
        state.user = JSON.parse(cachedRaw);
      } catch {
        state.user = null;
      }
    }
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.user) saveUserCache(data.user);
      } else if (res.status === 401) {
        saveUserCache(null);
        safeStorage.removeItem('ccse_local_premium');
      }
    } catch {
      /* Mantener caché offline si no hay red */
    }
  }

  async function consumeFreeQuestion() {
    if (isPremiumUser()) return;
    const nextLocal = getFreeQuestionsUsed() + 1;
    safeStorage.setItem('ccse_guest_free_used', String(nextLocal));

    if (state.user && state.user.id) {
      state.user.preguntas_gratis_usadas = nextLocal;
      state.user.free_remaining = Math.max(0, FREE_QUESTION_LIMIT - nextLocal);
      saveUserCache(state.user);
      try {
        const res = await apiFetch('/api/auth/consume-question', {
          method: 'POST',
          body: JSON.stringify({ userId: state.user.id })
        });
        if (res.user) saveUserCache(res.user);
      } catch {
        /* Mantener contador local si está offline */
      }
    }
  }

  // ================= UTILITIES =================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'opacity 0.22s, transform 0.22s';
      setTimeout(() => el.remove(), 240);
    }, 3400);
  }

  function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Error HTTP ${res.status}`);
    }
    return data;
  }

  // Carga bajo demanda del widget Cloudflare Turnstile (solo si TURNSTILE_SITE_KEY está activo en Render)
  let turnstileScriptPromise = null;
  function mountTurnstileIfEnabled(containerId, onToken) {
    const siteKey = state.config?.turnstileSiteKey;
    const host = document.getElementById(containerId);
    if (!siteKey || !host) return;

    const renderWidget = () => {
      if (!window.turnstile || !document.getElementById(containerId)) return;
      host.innerHTML = '';
      window.turnstile.render(host, {
        sitekey: siteKey,
        theme: 'light',
        callback: (token) => onToken(token),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken('')
      });
    };

    if (window.turnstile) {
      renderWidget();
      return;
    }
    if (!turnstileScriptPromise) {
      turnstileScriptPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.defer = true;
        s.onload = resolve;
        s.onerror = resolve;
        document.head.appendChild(s);
      });
    }
    turnstileScriptPromise.then(renderWidget);
  }

  function honeypotFieldHtml(id) {
    return `<input type="text" id="${id}" name="website_hp" value="" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;" />`;
  }

  // ================= CONFETTI CELEBRATION (INSTITUTIONAL PALETTE) =================
  function launchConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    canvas.classList.remove('hidden');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    const palette = ['#1B365D', '#1E6B52', '#A67C2E', '#8B2635', '#475569'];

    const pieces = Array.from({ length: 72 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      w: 6 + Math.random() * 5,
      h: 4 + Math.random() * 4,
      color: palette[Math.floor(Math.random() * palette.length)],
      vx: (Math.random() - 0.5) * 3.5,
      vy: 2.5 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.18
    }));

    let frames = 0;
    function tick() {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.055;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (frames < 120) {
        requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.classList.add('hidden');
      }
    }
    requestAnimationFrame(tick);
  }

  // ================= OFFLINE & SYNC =================
  function updateStatusBanner(customMsg = null, isSyncing = false) {
    const banner = document.getElementById('status-banner');
    if (customMsg) {
      banner.innerHTML = `${ico('refresh', 15)} <span>${escapeHtml(customMsg)}</span>`;
      banner.className = `status-banner ${isSyncing ? 'syncing' : ''}`;
      return;
    }
    if (!state.online) {
      banner.innerHTML = `${ico('wifiOff', 15)} <span>Modo sin conexión activo (${state.cachedQuestionCount} preguntas y gráficos en caché). El progreso se sincronizará automáticamente al recuperar la red.</span>`;
      banner.className = 'status-banner';
    } else if (state.pendingSyncCount > 0) {
      banner.innerHTML = `${ico('refresh', 15)} <span>Sincronizando ${state.pendingSyncCount} registros guardados offline...</span>`;
      banner.className = 'status-banner syncing';
    } else {
      banner.className = 'status-banner hidden';
    }
  }

  async function refreshOfflineCache(silent = true) {
    if (!navigator.onLine) return;
    try {
      const [qRes, imgRes] = await Promise.all([
        apiFetch('/api/questions'),
        apiFetch('/api/assets/images')
      ]);
      if (Array.isArray(qRes.questions)) {
        await OfflineDB.saveQuestions(qRes.questions);
        state.cachedQuestionCount = qRes.questions.length;
      }
      if (Array.isArray(imgRes.images)) {
        state.cachedImageCount = imgRes.images.length;
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'CACHE_IMAGES' });
        }
      }
      if (!silent) {
        showToast(`Caché offline actualizada: ${state.cachedQuestionCount} preguntas y ${state.cachedImageCount} recursos visuales.`, 'success');
      }
    } catch {
      /* Ignorar si la red cae durante el refresco */
    }
  }

  async function flushPendingSync() {
    const pending = await OfflineDB.getPendingSyncItems();
    state.pendingSyncCount = pending.length;
    if (pending.length === 0 || !navigator.onLine) {
      updateStatusBanner();
      return;
    }

    updateStatusBanner(`Sincronizando ${pending.length} registros offline...`, true);

    const byProfile = new Map();
    for (const item of pending) {
      if (!byProfile.has(item.profileId)) {
        byProfile.set(item.profileId, { answers: [], sessions: [], ids: [] });
      }
      const bucket = byProfile.get(item.profileId);
      bucket.ids.push(item.id);
      if (item.type === 'answer') bucket.answers.push(item.payload);
      if (item.type === 'session') bucket.sessions.push(item.payload);
    }

    let syncedAny = false;
    for (const [profileId, bucket] of byProfile.entries()) {
      try {
        await apiFetch(`/api/profiles/${profileId}/sync`, {
          method: 'POST',
          body: JSON.stringify({ answers: bucket.answers, sessions: bucket.sessions })
        });
        await OfflineDB.clearSyncItems(bucket.ids);
        syncedAny = true;
      } catch {
        /* Mantener en cola para reintentar luego */
      }
    }

    const remaining = await OfflineDB.getPendingSyncItems();
    state.pendingSyncCount = remaining.length;
    updateStatusBanner();

    if (syncedAny) {
      showToast('Progreso offline sincronizado correctamente.', 'success');
      await loadDashboard();
    }
  }

  // ================= BOOTSTRAP & DATA LOADING =================
  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      state.swRegistration = await navigator.serviceWorker.register('/service-worker.js');
    } catch (err) {
      console.warn('No se pudo registrar Service Worker:', err);
    }
  }

  function renderBootFallbackCard(detail = '') {
    const container = document.getElementById('view-home');
    if (!container) return;
    container.innerHTML = `
      <div class="card hero-card">
        <span class="badge badge-amber" style="margin-bottom:10px;">${ico('wifiOff', 13)} Conexión interrumpida</span>
        <h1 class="hero-greeting">No pudimos cargar tu progreso</h1>
        <p class="hero-sub">
          Comprueba que el servidor de CCSE Studio esté disponible o recarga la aplicación para reintentar.
          ${detail ? `<br /><span class="muted" style="font-size:0.82rem;">Detalle: ${escapeHtml(detail)}</span>` : ''}
        </p>
        <div class="hero-actions" style="margin-top:16px;">
          <button class="btn btn-primary btn-lg" id="btn-boot-retry">${ico('refresh', 17)} Reintentar ahora</button>
        </div>
      </div>
    `;
    const retryBtn = document.getElementById('btn-boot-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => loadInitialData());
    }
  }

  function getActivePartner() {
    return state.user?.partner || state.partner || null;
  }

  function isSponsoredFirmPartner() {
    const p = getActivePartner();
    return Boolean(p && p.firm_name && p.plan_type !== 'affiliate');
  }

  function renderPartnerRibbon() {
    const el = document.getElementById('partner-ribbon');
    if (!el) return;
    const p = getActivePartner();
    if (!p || !p.firm_name) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }
    const prefix = p.plan_type === 'affiliate' ? 'Recomendado por' : 'Acceso cortesía de';
    el.classList.remove('hidden');
    el.innerHTML = `
      <div class="partner-ribbon-inner">
        <span class="partner-ribbon-brand">
          ${ico('briefcase', 14)}
          <span>${prefix} <strong>${escapeHtml(p.firm_name)}</strong>${p.tagline ? ` · ${escapeHtml(p.tagline)}` : ''}</span>
        </span>
        <span class="partner-ribbon-tag">Despacho colaborador</span>
      </div>
    `;
  }

  async function resolvePartnerContext() {
    const params = new URLSearchParams(window.location.search);
    const urlSlug = String(params.get('partner') || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    const urlCode = String(params.get('code') || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (urlSlug) safeStorage.setItem('ccse_partner_slug', urlSlug);
    if (urlCode) safeStorage.setItem('ccse_partner_code', urlCode);

    if (state.user && state.user.partner) {
      state.partner = state.user.partner;
      if (state.partner.slug) safeStorage.setItem('ccse_partner_slug', state.partner.slug);
    } else {
      const slug = urlSlug || safeStorage.getItem('ccse_partner_slug') || '';
      if (slug) {
        try {
          const res = await apiFetch(`/api/partners/${encodeURIComponent(slug)}`);
          if (res && res.partner) state.partner = res.partner;
        } catch {
          /* Partner inactivo o inexistente */
        }
      }
    }

    // Si el cliente ya tiene sesión abierta y llegó con enlace de activación (?code=...), desbloquear su plaza automáticamente
    const pendingCode = urlCode || safeStorage.getItem('ccse_partner_code') || '';
    if (state.user && !state.user.is_premium && pendingCode) {
      try {
        const res = await apiFetch('/api/billing/redeem-coupon', {
          method: 'POST',
          body: JSON.stringify({ code: pendingCode })
        });
        if (res && res.user) {
          saveUserCache(res.user);
          if (res.user.partner) state.partner = res.user.partner;
          safeStorage.removeItem('ccse_partner_code');
          showToast(
            state.partner?.firm_name
              ? `Pack Completo activado cortesía de ${state.partner.firm_name}.`
              : 'Pack Completo activado correctamente.',
            'success'
          );
          refreshOfflineCache(true);
        }
      } catch {
        /* Si el código ya agotó plazas o no aplica, mantener flujo manual */
      }
    }

    renderPartnerRibbon();
  }

  async function loadInitialData() {
    await loadSavedUser();
    await resolvePartnerContext();
    const savedProfileId = Number(safeStorage.getItem('ccse_active_profile_id') || 0);
    const ownerKey = getDeviceOwnerKey();
    const profQuery = new URLSearchParams({ ownerKey });
    if (state.user && state.user.id) profQuery.set('userId', String(state.user.id));

    let lastBootError = '';
    try {
      const [cfg, profRes] = await Promise.all([
        apiFetch('/api/config'),
        apiFetch(`/api/profiles?${profQuery.toString()}`)
      ]);
      state.config = cfg;
      state.profiles = profRes.profiles || [];
      state.online = true;
      OfflineDB.setKV('config', cfg).catch(() => {});
      OfflineDB.setKV('profiles', state.profiles).catch(() => {});
    } catch (err) {
      lastBootError = err?.message || '';
      state.online = false;
      state.config = await OfflineDB.getKV('config').catch(() => null);
      state.profiles = (await OfflineDB.getKV('profiles').catch(() => [])) || [];
    }

    if (state.profiles.length > 0) {
      const found = state.profiles.find((p) => p.id === savedProfileId);
      state.activeProfileId = found ? found.id : state.profiles[0].id;
      safeStorage.setItem('ccse_active_profile_id', String(state.activeProfileId));
    }

    const cachedQs = await OfflineDB.getAllQuestions().catch(() => []);
    state.cachedQuestionCount = cachedQs.length;
    const pending = await OfflineDB.getPendingSyncItems().catch(() => []);
    state.pendingSyncCount = pending.length;

    await loadDashboard();
    if (!state.dashboard) {
      renderBootFallbackCard(lastBootError);
    }
    updateStatusBanner();

    if (navigator.onLine) {
      flushPendingSync().catch(() => {});
      refreshOfflineCache(true).catch(() => {});
    }
  }

  async function loadDashboard() {
    if (!state.activeProfileId) return;
    try {
      const dash = await apiFetch(`/api/profiles/${state.activeProfileId}/dashboard`);
      state.dashboard = dash;
      const idx = state.profiles.findIndex((p) => p.id === dash.profile.id);
      if (idx >= 0) state.profiles[idx] = dash.profile;
      else state.profiles.push(dash.profile);
      OfflineDB.setKV(`dashboard_${state.activeProfileId}`, dash).catch(() => {});
      OfflineDB.setKV('profiles', state.profiles).catch(() => {});
    } catch {
      const cached = await OfflineDB.getKV(`dashboard_${state.activeProfileId}`).catch(() => null);
      if (cached) state.dashboard = cached;
    }

    renderHeader();
    renderCurrentView();
  }

  // ================= HEADER & NAVIGATION =================
  function renderHeader() {
    const profile = state.dashboard?.profile || state.profiles.find((p) => p.id === state.activeProfileId);
    if (!profile) return;

    document.getElementById('hdr-streak').innerHTML = `${ico('flame', 14)}<span>${profile.streak_current}</span>`;
    document.getElementById('hdr-xp').innerHTML = `${ico('bolt', 14)}<span>${profile.xp} XP</span>`;
    const avatarEl = document.getElementById('hdr-avatar');
    avatarEl.innerHTML = CCSEIcons.avatarIcon(profile.avatar, 15);
    avatarEl.style.background = profile.color || '#1B365D';
    document.getElementById('hdr-name').textContent = profile.name;
  }

  function switchView(viewName) {
    if (state.currentView === 'tools' && viewName !== 'tools' && window.CCSEExtras) {
      CCSEExtras.stopAudioPlayback();
    }
    state.currentView = viewName;
    ['home', 'simulacro', 'tools', 'stats', 'settings'].forEach((v) => {
      const el = document.getElementById(`view-${v}`);
      if (el) el.classList.toggle('hidden', v !== viewName);
    });
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === viewName);
    });
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderCurrentView() {
    if (!state.dashboard) return;
    if (state.currentView === 'home') renderHomeView();
    else if (state.currentView === 'simulacro') renderSimulacroView();
    else if (state.currentView === 'tools') renderToolsViewWrapper();
    else if (state.currentView === 'stats') renderStatsView();
    else if (state.currentView === 'settings') renderSettingsView();
  }

  function renderToolsViewWrapper() {
    const container = document.getElementById('view-tools');
    if (!container || !window.CCSEExtras) return;
    CCSEExtras.renderToolsView(container, {
      isPremium: isPremiumUser,
      apiFetch,
      showToast,
      openPaywall: (trigger) => openPaywallModal(trigger),
      startSession: (mode, tarea) => startSession(mode, tarea),
      getProfiles: () => state.profiles
    });
  }

  // ================= INSTALL BANNER HELPERS =================
  function isStandalonePwa() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  }

  function renderInstallBannerHtml() {
    if (isStandalonePwa() || safeStorage.getItem('ccse_install_dismissed') === '1') {
      return '';
    }
    if (state.deferredInstallPrompt) {
      return `
        <div class="install-banner" id="home-install-banner">
          <div class="install-banner-text">
            <strong>${ico('smartphone', 16)} Instala CCSE Studio en tu dispositivo</strong>
            <span>Acceso directo a pantalla completa, estudio sin conexión y recordatorios diarios.</span>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            <button class="btn btn-primary btn-sm" id="btn-banner-install">${ico('download', 15)} Instalar app</button>
            <button class="btn btn-ghost btn-sm" id="btn-banner-dismiss" aria-label="Ocultar aviso">${ico('x', 15)}</button>
          </div>
        </div>
      `;
    }
    if (isIosDevice()) {
      return `
        <div class="install-banner" id="home-install-banner">
          <div class="install-banner-text">
            <strong>${ico('smartphone', 16)} Instala CCSE Studio en iPhone / iPad</strong>
            <span>En Safari pulsa <strong>Compartir</strong> y selecciona <strong>«Añadir a pantalla de inicio»</strong> para usarla como aplicación y activar notificaciones.</span>
          </div>
          <button class="btn btn-ghost btn-sm" id="btn-banner-dismiss" aria-label="Ocultar aviso">${ico('x', 15)}</button>
        </div>
      `;
    }
    return '';
  }

  function renderPlanStripHtml() {
    const premium = isPremiumUser();
    const used = Math.min(FREE_QUESTION_LIMIT, getFreeQuestionsUsed());
    const remaining = Math.max(0, FREE_QUESTION_LIMIT - used);
    const userLabel = state.user ? `${escapeHtml(state.user.nombre)} ${escapeHtml(state.user.apellidos)}` : null;
    const partner = getActivePartner();
    const sponsored = isSponsoredFirmPartner();

    if (premium) {
      const firmNote = sponsored ? `Cortesía de ${escapeHtml(partner.firm_name)} · ` : '';
      return `
        <div class="plan-strip is-premium">
          <div class="plan-strip-info">
            <span class="badge badge-success">${ico('unlock', 13)} Pack Completo Activo</span>
            <span>${firmNote}${userLabel ? `${userLabel} · ` : ''}Acceso ilimitado a las 300 preguntas y simulacros</span>
          </div>
          <div class="plan-strip-actions">
            ${
              !state.user
                ? `<button class="btn btn-secondary btn-sm" id="btn-strip-auth">${ico('user', 14)} Guardar cuenta</button>`
                : ''
            }
          </div>
        </div>
      `;
    }

    // Cliente de un despacho colaborador (prepago / co-branded): NO mostrar botón de cobro 14,99 €
    if (sponsored) {
      return `
        <div class="plan-strip">
          <div class="plan-strip-info">
            <span class="badge badge-primary">${ico('briefcase', 13)} Licencia ${escapeHtml(partner.firm_name)}</span>
            <span>
              ${userLabel ? `<strong>${userLabel}</strong> · ` : ''}Activa tu acceso completo incluido por tu despacho sin ningún coste.
            </span>
          </div>
          <div class="plan-strip-actions">
            ${
              !state.user
                ? `<button class="btn btn-secondary btn-sm" id="btn-strip-auth">${ico('user', 14)} Crear cuenta</button>`
                : ''
            }
            <button class="btn btn-primary btn-sm" id="btn-strip-upgrade">${ico('unlock', 14)} Activar código del despacho</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="plan-strip">
        <div class="plan-strip-info">
          <span class="badge badge-amber">${ico('lock', 13)} Prueba gratuita: ${used}/${FREE_QUESTION_LIMIT}</span>
          <span>
            ${
              userLabel
                ? `<strong>${userLabel}</strong> · `
                : ''
            }${remaining > 0 ? `Te quedan ${remaining} ${remaining === 1 ? 'pregunta gratuita' : 'preguntas gratuitas'}.` : 'Has completado las 5 preguntas gratuitas.'}
          </span>
        </div>
        <div class="plan-strip-actions">
          ${
            !state.user
              ? `<button class="btn btn-secondary btn-sm" id="btn-strip-auth">${ico('user', 14)} Acceso rápido</button>`
              : ''
          }
          <button class="btn btn-primary btn-sm" id="btn-strip-upgrade">${ico('creditCard', 14)} Pack Completo · 14,99 €</button>
        </div>
      </div>
    `;
  }

  function renderPredictorCardHtml(pred) {
    if (!pred) return '';
    const statusBadgeMap = {
      apto: { cls: 'badge-success', text: 'Proyección: APTO' },
      cerca: { cls: 'badge-amber', text: 'Cerca del APTO' },
      riesgo: { cls: 'badge-danger', text: 'Refuerzo necesario' },
      inicio: { cls: 'badge-neutral', text: 'Sin diagnóstico aún' }
    };
    const badge = statusBadgeMap[pred.status] || statusBadgeMap.inicio;
    const scoreColor =
      pred.status === 'apto'
        ? 'var(--success)'
        : pred.status === 'cerca'
        ? 'var(--amber)'
        : pred.status === 'riesgo'
        ? 'var(--danger)'
        : 'var(--primary)';

    let countdownHtml = `<span class="muted">${ico('calendar', 14)} Define tu fecha oficial de examen para calcular tu ritmo diario.</span>`;
    if (pred.exam_date && pred.days_remaining !== null) {
      if (pred.days_remaining > 0) {
        countdownHtml = `
          <span>
            ${ico('calendar', 14)} <strong>Faltan ${pred.days_remaining} ${pred.days_remaining === 1 ? 'día' : 'días'}</strong> para tu examen
            ${pred.recommended_daily_pace ? ` · Ritmo sugerido: <strong>${pred.recommended_daily_pace} preg./día</strong>` : ''}
          </span>
        `;
      } else if (pred.days_remaining === 0) {
        countdownHtml = `<span>${ico('calendar', 14)} <strong>¡Tu examen es hoy!</strong> Repasa la Chuleta Express en Estudio+.</span>`;
      } else {
        countdownHtml = `<span class="muted">${ico('calendar', 14)} Fecha de examen pasada (${pred.exam_date}). Actualízala si tienes nueva convocatoria.</span>`;
      }
    }

    return `
      <div class="card section-gap predictor-card status-${pred.status}">
        <div class="predictor-top">
          <div>
            <span class="badge ${badge.cls}" style="margin-bottom:6px;">${ico('shield', 12)} ${badge.text}</span>
            <h2 class="section-title" style="display:block;">Predictor de Aprobado CCSE</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.83rem;">${escapeHtml(pred.recommendation)}</p>
          </div>
          <div class="predictor-metrics">
            <div style="text-align:right;">
              <div class="predictor-score" style="color:${scoreColor};">${pred.estimated_score}/25</div>
              <div class="muted" style="font-size:0.74rem; font-weight:700;">Probabilidad: ${pred.pass_probability}%</div>
            </div>
          </div>
        </div>
        <div class="exam-date-row">
          <div>${countdownHtml}</div>
          <div style="display:flex; align-items:center; gap:6px;">
            <label for="exam-date-input" class="sr-only">Fecha de examen</label>
            <input type="date" id="exam-date-input" class="form-input" style="width:auto; padding:6px 10px; font-size:0.8rem;" value="${escapeHtml(pred.exam_date || '')}" />
            <button class="btn btn-secondary btn-sm" id="btn-save-exam-date">Guardar</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderHomeTeaserCardHtml() {
    const q = HOME_TEASER_QUESTIONS[state.homeTeaserIdx % HOME_TEASER_QUESTIONS.length];
    const selected = state.homeTeaserSelected;
    const answered = selected !== null;
    const isCorrect = answered && selected === q.correcta;
    const letters = ['A', 'B', 'C'];

    return `
      <div class="card section-gap teaser-card" id="home-teaser-card">
        <div class="teaser-top">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="badge" style="background:${q.colorSoft}; color:${q.color};">${ico('bolt', 12)} Reto rápido en vivo</span>
            <span class="muted" style="font-size:0.78rem; font-weight:700;">${escapeHtml(q.tarea)}</span>
          </div>
          <span class="teaser-counter">${(state.homeTeaserIdx % HOME_TEASER_QUESTIONS.length) + 1}/${HOME_TEASER_QUESTIONS.length}</span>
        </div>

        <div class="teaser-layout">
          <button type="button" class="teaser-thumb-btn" id="btn-teaser-img" data-src="${escapeHtml(q.image)}" data-alt="${escapeHtml(q.imageAlt)}" title="Ampliar recurso visual">
            <img src="${escapeHtml(q.image)}" alt="${escapeHtml(q.imageAlt)}" loading="lazy" />
            <span class="teaser-thumb-tag">${ico('zoomIn', 12)} Ampliar</span>
          </button>

          <div class="teaser-body">
            <h2 class="teaser-question">${escapeHtml(q.pregunta)}</h2>
            <div class="teaser-options">
              ${q.opciones
                .map((opt, idx) => {
                  let cls = 'teaser-opt';
                  if (answered) {
                    if (idx === q.correcta) cls += ' is-correct';
                    else if (idx === selected) cls += ' is-wrong';
                    else cls += ' is-dim';
                  }
                  return `
                    <button type="button" class="${cls}" data-teaser-opt="${idx}" ${answered ? 'disabled' : ''}>
                      <span class="teaser-opt-key">${letters[idx]}</span>
                      <span class="teaser-opt-text">${escapeHtml(opt)}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>

            ${
              answered
                ? `
              <div class="teaser-feedback ${isCorrect ? 'ok' : 'fail'}">
                <div class="teaser-feedback-title">
                  ${isCorrect ? `${ico('checkCircle', 16)} ¡Respuesta correcta!` : `${ico('info', 16)} Respuesta correcta: ${letters[q.correcta]}`}
                </div>
                <p>${escapeHtml(q.explicacion)}</p>
                <div class="teaser-feedback-actions">
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-teaser-next">${ico('refresh', 14)} Otra pregunta</button>
                  <button type="button" class="btn btn-primary btn-sm" id="btn-teaser-start">${ico('bolt', 14)} Empezar lección completa</button>
                </div>
              </div>
            `
                : `
              <p class="teaser-hint">${ico('info', 13)} Toca una opción para comprobar tu nivel al instante (no consume tus 5 preguntas gratuitas).</p>
            `
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderHomeToolsShowcaseHtml() {
    return `
      <div class="card section-gap showcase-card">
        <div class="section-header" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title">${ico('layers', 18)} Herramientas exclusivas Estudio+</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.83rem;">
              Estudia más rápido con audio manos libres, mapa interactivo de España y chuleta de cifras clave.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-showcase-all">Ver todo ${ico('arrowRight', 13)}</button>
        </div>

        <div class="showcase-grid">
          <button type="button" class="showcase-tile" data-open-tool="audio">
            <span class="showcase-ico" style="background:var(--primary-soft); color:var(--primary);">${ico('headphones', 19)}</span>
            <div class="showcase-text">
              <strong>Modo Audio</strong>
              <span>Escucha las 300 preguntas camino al trabajo</span>
            </div>
          </button>

          <button type="button" class="showcase-tile" data-open-tool="map">
            <span class="showcase-ico" style="background:var(--success-soft); color:var(--success);">${ico('mapPin', 19)}</span>
            <div class="showcase-text">
              <strong>Mapa de España</strong>
              <span>17 CCAA, capitales, lenguas y reto visual</span>
            </div>
          </button>

          <button type="button" class="showcase-tile" data-open-tool="chuleta">
            <span class="showcase-ico" style="background:var(--amber-soft); color:var(--amber);">${ico('book', 19)}</span>
            <div class="showcase-text">
              <strong>Chuleta Express</strong>
              <span>Fechas, edades y teléfonos (112 · 016 · 060)</span>
            </div>
          </button>
        </div>
      </div>
    `;
  }

  // ================= VIEW 1: HOME & SKILL TREE =================
  function renderHomeView() {
    const container = document.getElementById('view-home');
    const { profile, tareas, weakestTarea, summary } = state.dashboard;
    const today = profile.today || { questions_answered: 0, progress_pct: 0, goal_completed: false };
    const remaining = Math.max(0, profile.daily_goal_questions - today.questions_answered);
    const isFreshVisitor = Number(summary?.seen_questions || 0) === 0 && Number(today.questions_answered || 0) === 0;

    const greetingMsg = today.goal_completed
      ? `Objetivo completado, <span class="tone-muted">${escapeHtml(profile.name)}.</span>`
      : isFreshVisitor && profile.name === 'Invitado'
      ? `Tu camino al APTO <span class="tone-muted">en el CCSE 2026.</span>`
      : `Bienvenido de nuevo, <span class="tone-muted">${escapeHtml(profile.name)}.</span>`;

    const subMsg = today.goal_completed
      ? `Racha activa de ${profile.streak_current} ${profile.streak_current === 1 ? 'día' : 'días'}. Puedes reforzar tareas o realizar un simulacro oficial.`
      : isFreshVisitor
      ? 'Prepárate con el temario CCSE 2026 (300 preguntas comentadas, simulacros cronometrados y 13 gráficos visuales). Empieza ahora tu primera lección de 3 minutos.'
      : `Te faltan ${remaining} ${remaining === 1 ? 'pregunta' : 'preguntas'} para completar tu objetivo de hoy y mantener la racha.`;

    container.innerHTML = `
      ${renderInstallBannerHtml()}
      ${renderPlanStripHtml()}
      <div class="card hero-card">
        <div class="hero-top">
          <div style="min-width:0;">
            ${
              isFreshVisitor
                ? `<span class="badge badge-cobalt" style="margin-bottom:8px;">${ico('shield', 12)} Temario CCSE 2026 · 300 preguntas + 13 gráficos</span>`
                : ''
            }
            <h1 class="hero-greeting">${greetingMsg}</h1>
            <p class="hero-sub">${subMsg}</p>
          </div>
          ${CCSECharts.renderProgressRing(
            today.progress_pct,
            today.goal_completed ? '#34D399' : '#FFFFFF',
            74,
            6,
            `${today.questions_answered}/${profile.daily_goal_questions}`
          )}
        </div>

        ${
          isFreshVisitor
            ? `
          <div class="hero-highlights">
            <span>${ico('check', 13)} 5 preguntas gratis sin tarjeta</span>
            <span>${ico('check', 13)} Funciona 100% sin conexión</span>
            <span>${ico('check', 13)} Explicación en cada respuesta</span>
          </div>
        `
            : `
          <div class="daily-bar-wrap">
            <div class="daily-bar-labels">
              <span>Meta diaria (${profile.daily_goal_questions} preguntas)</span>
              <span>${today.progress_pct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${today.goal_completed ? 'done' : ''}" style="width:${today.progress_pct}%"></div>
            </div>
          </div>
        `
        }

        <div class="hero-actions">
          <button class="btn btn-primary btn-lg" id="btn-launch-quick">
            ${ico('bolt', 18)} ${isFreshVisitor ? 'Empezar mi primera lección (3 min)' : 'Lección de 3 minutos (10 preguntas)'}
          </button>
          <button class="btn btn-secondary btn-lg" id="btn-launch-sim-home">
            ${ico('clock', 18)} Simulacro Oficial (25 preg.)
          </button>
        </div>
      </div>

      ${renderHomeTeaserCardHtml()}
      ${renderHomeToolsShowcaseHtml()}
      ${renderPredictorCardHtml(state.dashboard.predictor)}

      <div class="quick-cards-row">
        <button class="action-tile" id="btn-launch-review">
          <span class="tile-icon" style="background:var(--danger-soft); color:var(--danger);">${ico('refresh', 20)}</span>
          <div class="tile-body">
            <h2 class="tile-title">Repaso Inteligente</h2>
            <p class="tile-desc">
              ${
                profile.review_due_count > 0
                  ? `${profile.review_due_count} ${profile.review_due_count === 1 ? 'pregunta fallada o pendiente' : 'preguntas falladas o pendientes'} de consolidar.`
                  : 'Sin fallos pendientes. Memoria al día.'
              }
            </p>
          </div>
          <span class="badge ${profile.review_due_count > 0 ? 'badge-danger' : 'badge-success'}">
            ${profile.review_due_count > 0 ? `${profile.review_due_count} pendientes` : 'Al día'}
          </span>
        </button>

        ${
          weakestTarea
            ? `
          <button class="action-tile" id="btn-practice-weak" data-tarea="${weakestTarea.id}">
            <span class="tile-icon" style="background:${weakestTarea.colorSoft}; color:${weakestTarea.color};">${ico('target', 20)}</span>
            <div class="tile-body">
              <h2 class="tile-title">Área prioritaria: ${weakestTarea.codigo}</h2>
              <p class="tile-desc">${escapeHtml(weakestTarea.nombreCorto)} · ${weakestTarea.mastery_pct}% de dominio</p>
            </div>
            <span class="badge badge-primary">Practicar ${ico('arrowRight', 13)}</span>
          </button>
        `
            : ''
        }
      </div>

      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('route', 19)} Ruta de aprendizaje CCSE</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.84rem;">
              5 tareas oficiales del Instituto Cervantes · ${summary.mastered_questions}/${summary.total_questions} preguntas dominadas (${summary.overall_mastery_pct}%)
            </p>
          </div>
          <span class="badge badge-neutral">Banco: ${summary.total_questions} preg.</span>
        </div>

        <div class="skill-tree">
          ${tareas
            .map((t) => {
              const isWeak = weakestTarea && weakestTarea.id === t.id && t.mastery_pct < 80;
              return `
                <div class="skill-node ${isWeak ? 'is-weak' : ''}">
                  <div class="skill-ring-wrap">
                    ${CCSECharts.renderProgressRing(t.mastery_pct, t.color, 68, 6.5)}
                  </div>
                  <div class="skill-info">
                    <div class="skill-meta-row">
                      <span class="badge" style="background:${t.colorSoft}; color:${t.color};">${t.codigo} · Nivel ${t.level}/5</span>
                      ${isWeak ? '<span class="badge badge-danger">Refuerzo recomendado</span>' : ''}
                      ${t.failed_questions > 0 ? `<span class="badge badge-amber">${t.failed_questions} a repasar</span>` : ''}
                    </div>
                    <h3 class="skill-title">${escapeHtml(t.nombre)}</h3>
                    <p class="skill-desc">${escapeHtml(t.descripcion)}</p>
                    <div class="skill-footer">
                      <div style="display:flex; align-items:center; gap:8px;">
                        <span class="stars-row" aria-label="Nivel ${t.level} de 5">${CCSEIcons.levelStars(t.level, 5)}</span>
                        <span class="muted" style="font-size:0.79rem;">
                          ${t.mastered_questions}/${t.total_questions} dominadas
                        </span>
                      </div>
                      <button class="btn btn-secondary btn-sm btn-practice-tarea" data-tarea="${t.id}">
                        Practicar ${t.codigo}
                      </button>
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    document.getElementById('btn-launch-quick').addEventListener('click', () => startSession('quick'));
    document.getElementById('btn-launch-sim-home').addEventListener('click', () => startSession('simulacro'));
    document.getElementById('btn-launch-review').addEventListener('click', () => startSession('review'));

    const stripAuthBtn = document.getElementById('btn-strip-auth');
    if (stripAuthBtn) stripAuthBtn.addEventListener('click', () => openAuthModal('register'));
    const stripUpgradeBtn = document.getElementById('btn-strip-upgrade');
    if (stripUpgradeBtn) stripUpgradeBtn.addEventListener('click', () => openPaywallModal('upgrade'));

    const saveExamBtn = document.getElementById('btn-save-exam-date');
    if (saveExamBtn) {
      saveExamBtn.addEventListener('click', async () => {
        const val = document.getElementById('exam-date-input').value || null;
        try {
          await apiFetch(`/api/profiles/${state.activeProfileId}`, {
            method: 'PUT',
            body: JSON.stringify({ exam_date: val })
          });
          showToast(val ? `Fecha de examen guardada (${val}).` : 'Fecha de examen eliminada.', 'success');
          await loadDashboard();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    const bannerInstallBtn = document.getElementById('btn-banner-install');
    if (bannerInstallBtn) {
      bannerInstallBtn.addEventListener('click', async () => {
        if (!state.deferredInstallPrompt) return;
        state.deferredInstallPrompt.prompt();
        await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
        renderHomeView();
      });
    }
    const bannerDismissBtn = document.getElementById('btn-banner-dismiss');
    if (bannerDismissBtn) {
      bannerDismissBtn.addEventListener('click', () => {
        safeStorage.setItem('ccse_install_dismissed', '1');
        renderHomeView();
      });
    }

    // Eventos del Reto Rápido Interactivo en portada
    const teaserImgBtn = document.getElementById('btn-teaser-img');
    if (teaserImgBtn) {
      teaserImgBtn.addEventListener('click', () => openLightbox(teaserImgBtn.dataset.src, teaserImgBtn.dataset.alt));
    }
    container.querySelectorAll('[data-teaser-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.homeTeaserSelected = Number(btn.dataset.teaserOpt);
        renderHomeView();
      });
    });
    const teaserNextBtn = document.getElementById('btn-teaser-next');
    if (teaserNextBtn) {
      teaserNextBtn.addEventListener('click', () => {
        state.homeTeaserIdx = (state.homeTeaserIdx + 1) % HOME_TEASER_QUESTIONS.length;
        state.homeTeaserSelected = null;
        renderHomeView();
      });
    }
    const teaserStartBtn = document.getElementById('btn-teaser-start');
    if (teaserStartBtn) {
      teaserStartBtn.addEventListener('click', () => startSession('quick'));
    }

    // Eventos de accesos directos a Estudio+
    const showcaseAllBtn = document.getElementById('btn-showcase-all');
    if (showcaseAllBtn) {
      showcaseAllBtn.addEventListener('click', () => switchView('tools'));
    }
    container.querySelectorAll('[data-open-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (window.CCSEExtras && typeof CCSEExtras.setActiveTool === 'function') {
          CCSEExtras.setActiveTool(btn.dataset.openTool);
        }
        switchView('tools');
      });
    });

    const weakBtn = document.getElementById('btn-practice-weak');
    if (weakBtn) {
      weakBtn.addEventListener('click', () => startSession('tarea', Number(weakBtn.dataset.tarea)));
    }
    container.querySelectorAll('.btn-practice-tarea').forEach((btn) => {
      btn.addEventListener('click', () => startSession('tarea', Number(btn.dataset.tarea)));
    });
  }

  // ================= VIEW 2: SIMULACRO =================
  function renderSimulacroView() {
    const container = document.getElementById('view-simulacro');
    const { recentSimulacros, summary } = state.dashboard;

    container.innerHTML = `
      <div class="card hero-card">
        <span class="badge badge-cobalt" style="margin-bottom:10px;">${ico('shield', 13)} Formato oficial Instituto Cervantes</span>
        <h1 class="hero-greeting">Simulacro Oficial CCSE</h1>
        <p class="hero-sub">
          Evalúa tu preparación en condiciones reales de examen: 25 preguntas aleatorias ponderadas entre las 5 tareas oficiales con un límite de 45 minutos.
        </p>

        <div class="kpi-grid" style="margin:18px 0;">
          <div class="kpi-card">
            <div class="kpi-label">Preguntas</div>
            <div class="kpi-value">25</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Tiempo límite</div>
            <div class="kpi-value">45 min</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Mínimo APTO</div>
            <div class="kpi-value" style="color:var(--success);">15 / 25</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Banco activo</div>
            <div class="kpi-value">${summary.total_questions}</div>
          </div>
        </div>

        <button class="btn btn-primary btn-lg" id="btn-start-simulacro">
          ${ico('clock', 18)} Iniciar Simulacro Oficial
        </button>
      </div>

      <div class="card section-gap">
        <div class="section-header">
          <h2 class="section-title">${ico('clipboard', 18)} Historial de simulacros</h2>
          <span class="muted" style="font-size:0.82rem;">${recentSimulacros.length} realizados</span>
        </div>

        ${
          recentSimulacros.length === 0
            ? `<p class="muted" style="font-size:0.88rem;">Todavía no has completado ningún simulacro con este perfil. Realiza el primero para obtener tu desglose por tarea.</p>`
            : recentSimulacros
                .map((s) => {
                  const pct = s.total_questions > 0 ? Math.round((s.correct_answers / s.total_questions) * 100) : 0;
                  const dateLabel = new Date(s.completed_at + (s.completed_at.endsWith('Z') ? '' : 'Z')).toLocaleDateString('es-ES', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit'
                  });
                  return `
                    <div class="profile-row" style="margin-bottom:10px;">
                      <div>
                        <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px; flex-wrap:wrap;">
                          <span class="badge ${s.passed ? 'badge-success' : 'badge-danger'}">${s.passed ? 'APTO' : 'NO APTO'}</span>
                          <strong>${s.correct_answers}/${s.total_questions} aciertos (${pct}%)</strong>
                        </div>
                        <span class="muted" style="font-size:0.8rem;">${dateLabel} · Duración: ${formatDuration(s.duration_seconds || 0)}</span>
                      </div>
                      <div style="display:flex; align-items:center; gap:8px;">
                        <span class="badge badge-cobalt">+${s.xp_earned} XP</span>
                        <button class="btn btn-secondary btn-sm btn-hist-diploma" data-sim-idx="${s.id}" title="Descargar o compartir diploma">
                          ${ico('share', 14)} Diploma
                        </button>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    `;

    document.getElementById('btn-start-simulacro').addEventListener('click', () => startSession('simulacro'));
    container.querySelectorAll('.btn-hist-diploma').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const simItem = recentSimulacros.find((x) => x.id === Number(btn.dataset.simIdx));
        if (!simItem || !window.CCSEExtras) return;
        const result = await CCSEExtras.shareOrDownloadDiploma({
          profileName: state.dashboard.profile.name,
          correctAnswers: simItem.correct_answers,
          totalQuestions: simItem.total_questions,
          passed: simItem.passed,
          durationSeconds: simItem.duration_seconds,
          breakdown: simItem.breakdown
        });
        showToast(result === 'shared' ? 'Diploma compartido.' : 'Informe PNG descargado.', 'success');
      });
    });
  }

  // ================= VIEW 3: PROGRESO / STATS =================
  function renderStatsView() {
    const container = document.getElementById('view-stats');
    const { profile, summary, tareas, last7Days, weakestTarea } = state.dashboard;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Dominio temario</div>
          <div class="kpi-value" style="color:var(--success);">${summary.overall_mastery_pct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Precisión media</div>
          <div class="kpi-value" style="color:var(--primary);">${summary.global_accuracy_pct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Racha / Récord</div>
          <div class="kpi-value" style="color:var(--amber);">${ico('flame', 19)} ${profile.streak_current} <span class="muted" style="font-size:0.85rem;">/ ${profile.streak_best}</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Experiencia total</div>
          <div class="kpi-value" style="color:var(--ink);">${ico('bolt', 19)} ${profile.xp}</div>
        </div>
      </div>

      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('chart', 18)} Dominio por cada una de las 5 tareas</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">Porcentaje de preguntas consolidadas y precisión acumulada</p>
          </div>
          ${
            weakestTarea
              ? `<button class="btn btn-primary btn-sm" id="btn-stats-weak" data-tarea="${weakestTarea.id}">Reforzar ${weakestTarea.codigo}</button>`
              : ''
          }
        </div>
        ${CCSECharts.renderTareaMasteryChart(tareas)}
      </div>

      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('award', 18)} Evolución de los últimos 7 días</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">Preguntas respondidas cada día frente a tu meta (${profile.daily_goal_questions}/día)</p>
          </div>
        </div>
        ${CCSECharts.renderWeeklyActivityChart(last7Days, profile.daily_goal_questions)}
      </div>
    `;

    const weakBtn = document.getElementById('btn-stats-weak');
    if (weakBtn) {
      weakBtn.addEventListener('click', () => startSession('tarea', Number(weakBtn.dataset.tarea)));
    }
  }

  // ================= VIEW 4: SETTINGS, GOALS, PROFILES & PUSH =================
  function renderSettingsView() {
    const container = document.getElementById('view-settings');
    const profile = state.dashboard.profile;
    const goals = state.config?.dailyGoals || [
      { id: 'relajado', label: 'Relajado', minutes: 5, questions: 10, description: '5 min · 10 preguntas al día' },
      { id: 'normal', label: 'Normal', minutes: 10, questions: 20, description: '10 min · 20 preguntas al día' },
      { id: 'intenso', label: 'Intenso', minutes: 15, questions: 30, description: '15 min · 30 preguntas al día' }
    ];

    const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const pushPerm = pushSupported ? Notification.permission : 'unsupported';
    const premium = isPremiumUser();
    const freeUsed = Math.min(FREE_QUESTION_LIMIT, getFreeQuestionsUsed());
    const providerNames = { google: 'Google / Gmail', apple: 'Apple / iPhone', email: 'Correo electrónico' };

    container.innerHTML = `
      <!-- Cuenta y Pack Completo -->
      <div class="card">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('user', 18)} Cuenta de acceso y Pack Completo</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
              ${
                state.user
                  ? `${escapeHtml(state.user.nombre)} ${escapeHtml(state.user.apellidos)} · ${escapeHtml(state.user.email)} · ${escapeHtml(state.user.telefono)} (${providerNames[state.user.auth_provider] || 'Correo'})`
                  : 'Regístrate con Google, Apple o correo electrónico (solo nombre, apellidos, correo y teléfono).'
              }
            </p>
          </div>
          <span class="badge ${premium ? 'badge-success' : 'badge-amber'}">
            ${premium ? 'Pack Completo · Activo' : `Prueba gratuita (${freeUsed}/${FREE_QUESTION_LIMIT})`}
          </span>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:10px;">
          ${
            !state.user
              ? `<button class="btn btn-secondary" id="btn-settings-auth">${ico('user', 16)} Registro rápido / Acceder</button>`
              : `<button class="btn btn-secondary btn-sm" id="btn-settings-auth">${ico('user', 15)} Actualizar datos</button>
                 <button class="btn btn-ghost btn-sm" id="btn-settings-logout">Cerrar sesión</button>`
          }
          ${
            !premium
              ? isSponsoredFirmPartner()
                ? `<button class="btn btn-primary" id="btn-settings-upgrade">${ico('unlock', 16)} Activar código de ${escapeHtml(getActivePartner().firm_name)}</button>`
                : `<button class="btn btn-primary" id="btn-settings-upgrade">${ico('creditCard', 16)} Desbloquear Pack Completo (14,99 €)</button>`
              : ''
          }
        </div>
      </div>

      <!-- Daily Goal -->
      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('target', 18)} Meta diaria de estudio</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">Selecciona un ritmo diario sostenible para consolidar tu racha</p>
          </div>
        </div>
        <div class="goal-grid">
          ${goals
            .map((g) => {
              const active = profile.daily_goal_questions === g.questions;
              return `
                <button class="goal-option ${active ? 'active' : ''}" data-goal="${g.questions}">
                  <div>
                    <div style="font-weight:800; font-size:0.94rem;">${g.label}</div>
                    <div class="muted" style="font-size:0.8rem;">${g.description}</div>
                  </div>
                  <span style="color:var(--primary);">${active ? ico('check', 18) : ''}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>

      <!-- Push Notifications -->
      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('bell', 18)} Recordatorio diario inteligente (17:00 – 18:00)</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
              Política anti-spam: solo recibirás notificación si aún no has completado tu meta diaria de hoy.
            </p>
          </div>
          <span class="badge ${profile.push_subscribed && profile.notification_enabled ? 'badge-success' : 'badge-neutral'}">
            ${profile.push_subscribed && profile.notification_enabled ? 'Activas' : 'Inactivas'}
          </span>
        </div>

        <label style="font-weight:700; font-size:0.85rem; display:block;">Hora preferida del recordatorio:</label>
        <div class="time-chips">
          ${PUSH_TIME_PRESETS.map(
            (t) => `
              <button class="time-chip ${profile.notification_time === t ? 'active' : ''}" data-push-time="${t}">
                ${t}${t === '17:30' ? ' (Rec.)' : ''}
              </button>
            `
          ).join('')}
        </div>

        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:16px;">
          <label for="custom-push-time" class="muted" style="font-size:0.82rem; font-weight:600;">Hora personalizada:</label>
          <input type="time" id="custom-push-time" class="form-input" style="width:auto;" value="${escapeHtml(profile.notification_time || '17:30')}" />
          <button class="btn btn-secondary btn-sm" id="btn-save-custom-time">Guardar hora</button>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:10px;">
          <button class="btn btn-primary" id="btn-enable-push" ${!pushSupported ? 'disabled' : ''}>
            ${ico('bell', 16)} ${profile.push_subscribed ? 'Sincronizar dispositivo' : 'Activar notificaciones push'}
          </button>
          <button class="btn btn-secondary" id="btn-test-push">
            ${ico('send', 15)} Enviar prueba
          </button>
          ${
            profile.push_subscribed
              ? `<button class="btn btn-ghost btn-sm" id="btn-disable-push">Desactivar</button>`
              : ''
          }
        </div>
        ${
          !pushSupported
            ? `<p class="muted" style="font-size:0.8rem; margin-top:10px;">Este navegador no admite Web Push API. Utiliza Chrome, Edge o Safari (iOS 16.4+ instalada en pantalla de inicio).</p>`
            : pushPerm === 'denied'
            ? `<p style="color:var(--danger); font-size:0.82rem; margin-top:10px; font-weight:600;">Los permisos de notificación están bloqueados en el navegador. Habilítalos desde los ajustes del sitio.</p>`
            : ''
        }
      </div>

      <!-- Local Profiles -->
      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('users', 18)} Perfiles locales en este dispositivo</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">Progreso, racha, XP y cola de repaso independientes por usuario</p>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-open-new-profile">${ico('plus', 15)} Nuevo perfil</button>
        </div>

        <div class="profile-list">
          ${state.profiles
            .map(
              (p) => `
              <div class="profile-row ${p.id === state.activeProfileId ? 'active' : ''}">
                <div style="display:flex; align-items:center; gap:12px;">
                  <span class="profile-avatar" style="width:38px; height:38px; background:${p.color}">${CCSEIcons.avatarIcon(p.avatar, 19)}</span>
                  <div>
                    <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                      <strong>${escapeHtml(p.name)}</strong>
                      ${p.id === state.activeProfileId ? '<span class="badge badge-primary">Activo</span>' : ''}
                    </div>
                    <div class="muted" style="font-size:0.79rem;">
                      Racha ${formatDays(p.streak_current)} · ${p.xp} XP · Meta ${p.daily_goal_questions}/día
                    </div>
                  </div>
                </div>
                <div style="display:flex; gap:6px;">
                  ${
                    p.id !== state.activeProfileId
                      ? `<button class="btn btn-secondary btn-sm btn-switch-profile" data-pid="${p.id}">Seleccionar</button>`
                      : ''
                  }
                  ${
                    state.profiles.length > 1
                      ? `<button class="btn btn-danger-outline btn-sm btn-delete-profile" data-pid="${p.id}" aria-label="Eliminar perfil" title="Eliminar perfil">${ico('trash', 15)}</button>`
                      : ''
                  }
                </div>
              </div>
            `
            )
            .join('')}
        </div>
      </div>

      <!-- Offline & PWA -->
      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('download', 18)} Almacenamiento Offline e Instalación PWA</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
              Preguntas en IndexedDB: <strong>${state.cachedQuestionCount}</strong> · Recursos visuales: <strong>${state.cachedImageCount}</strong> · Pendientes de sincronización: <strong>${state.pendingSyncCount}</strong>
            </p>
          </div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:10px;">
          <button class="btn btn-secondary" id="btn-refresh-offline">${ico('refresh', 16)} Actualizar caché offline</button>
          ${
            state.deferredInstallPrompt
              ? `<button class="btn btn-primary" id="btn-install-pwa">${ico('smartphone', 16)} Instalar CCSE Studio</button>`
              : ''
          }
        </div>
      </div>

      <!-- Soporte técnico / Mesa de Ayuda -->
      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">${ico('mail', 18)} Soporte técnico (Mesa de Ayuda)</h2>
            <p class="muted" style="margin:3px 0 0; font-size:0.82rem;">
              ¿Tienes alguna incidencia técnica, problema con tu acceso o con un pago? Escríbenos y lo revisaremos.
            </p>
          </div>
        </div>
        <form id="settings-support-form" novalidate>
          <div class="form-grid-2">
            <div class="form-row">
              <label for="sup-email" style="font-weight:700; font-size:0.82rem;">Tu correo de contacto</label>
              <input id="sup-email" type="email" class="form-input" placeholder="tu@correo.com" value="${escapeHtml(state.user?.email || '')}" required />
            </div>
            <div class="form-row">
              <label for="sup-subject" style="font-weight:700; font-size:0.82rem;">Asunto</label>
              <input id="sup-subject" type="text" class="form-input" placeholder="Ej. Problema al iniciar sesión" maxlength="120" required />
            </div>
          </div>
          <div class="form-row">
            <label for="sup-msg" style="font-weight:700; font-size:0.82rem;">Describe la incidencia técnica</label>
            <textarea id="sup-msg" rows="3" class="form-input" placeholder="Indica brevemente qué ocurrió y desde qué dispositivo accedes..." maxlength="1500" required></textarea>
          </div>
          ${honeypotFieldHtml('sup-hp')}
          <div id="turnstile-support" style="margin-bottom:10px;"></div>
          <button type="submit" class="btn btn-secondary" id="btn-sup-submit">${ico('send', 15)} Enviar incidencia a Soporte</button>
        </form>
      </div>
    `;

    let supportTurnstileToken = '';
    mountTurnstileIfEnabled('turnstile-support', (tok) => {
      supportTurnstileToken = tok;
    });

    const supportForm = document.getElementById('settings-support-form');
    if (supportForm) {
      supportForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('sup-email').value.trim();
        const subject = document.getElementById('sup-subject').value.trim();
        const message = document.getElementById('sup-msg').value.trim();
        const website_hp = document.getElementById('sup-hp')?.value || '';
        const btn = document.getElementById('btn-sup-submit');
        btn.disabled = true;
        btn.textContent = 'Enviando...';
        try {
          const res = await apiFetch('/api/support/tickets', {
            method: 'POST',
            body: JSON.stringify({
              nombre: state.user ? `${state.user.nombre} ${state.user.apellidos}` : profile.name,
              email,
              subject,
              message,
              website_hp,
              turnstileToken: supportTurnstileToken
            })
          });
          showToast(res.message || 'Incidencia enviada correctamente.', 'success');
          document.getElementById('sup-subject').value = '';
          document.getElementById('sup-msg').value = '';
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          btn.disabled = false;
          btn.innerHTML = `${ico('send', 15)} Enviar incidencia a Soporte`;
        }
      });
    }

    const settingsAuthBtn = document.getElementById('btn-settings-auth');
    if (settingsAuthBtn) settingsAuthBtn.addEventListener('click', () => openAuthModal('register'));
    const settingsUpgradeBtn = document.getElementById('btn-settings-upgrade');
    if (settingsUpgradeBtn) settingsUpgradeBtn.addEventListener('click', () => openPaywallModal('upgrade'));
    const settingsLogoutBtn = document.getElementById('btn-settings-logout');
    if (settingsLogoutBtn) {
      settingsLogoutBtn.addEventListener('click', async () => {
        await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
        saveUserCache(null);
        safeStorage.removeItem('ccse_local_premium');
        safeStorage.removeItem('ccse_active_profile_id');
        safeStorage.removeItem('ccse_device_owner_key');
        safeStorage.removeItem('ccse_partner_code');
        showToast('Sesión cerrada en este dispositivo.', 'info');
        await loadInitialData();
      });
    }

    container.querySelectorAll('[data-goal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const goal = Number(btn.dataset.goal);
        try {
          await apiFetch(`/api/profiles/${state.activeProfileId}`, {
            method: 'PUT',
            body: JSON.stringify({ daily_goal_questions: goal })
          });
          showToast(`Meta diaria actualizada a ${goal} preguntas.`, 'success');
          await loadDashboard();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('[data-push-time]').forEach((btn) => {
      btn.addEventListener('click', () => updateNotificationTime(btn.dataset.pushTime));
    });
    document.getElementById('btn-save-custom-time').addEventListener('click', () => {
      const val = document.getElementById('custom-push-time').value;
      if (val) updateNotificationTime(val);
    });

    document.getElementById('btn-enable-push').addEventListener('click', subscribeToPush);
    document.getElementById('btn-test-push').addEventListener('click', sendTestPush);
    const disableBtn = document.getElementById('btn-disable-push');
    if (disableBtn) disableBtn.addEventListener('click', unsubscribeFromPush);

    document.getElementById('btn-open-new-profile').addEventListener('click', () => openProfileModal(true));
    container.querySelectorAll('.btn-switch-profile').forEach((btn) => {
      btn.addEventListener('click', () => switchProfile(Number(btn.dataset.pid)));
    });
    container.querySelectorAll('.btn-delete-profile').forEach((btn) => {
      btn.addEventListener('click', () => deleteProfile(Number(btn.dataset.pid)));
    });

    document.getElementById('btn-refresh-offline').addEventListener('click', async () => {
      await refreshOfflineCache(false);
      renderSettingsView();
    });
    const installBtn = document.getElementById('btn-install-pwa');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!state.deferredInstallPrompt) return;
        state.deferredInstallPrompt.prompt();
        await state.deferredInstallPrompt.userChoice;
        state.deferredInstallPrompt = null;
        renderSettingsView();
      });
    }
  }

  // ================= WEB PUSH ACTIONS =================
  async function updateNotificationTime(timeStr) {
    try {
      await apiFetch(`/api/profiles/${state.activeProfileId}/notifications`, {
        method: 'PUT',
        body: JSON.stringify({ notification_time: timeStr })
      });
      showToast(`Recordatorio programado a las ${timeStr}.`, 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function subscribeToPush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('Este navegador no soporta notificaciones Web Push.', 'error');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        showToast('Debes conceder permiso de notificaciones en el navegador.', 'error');
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await apiFetch('/api/push/vapid-public-key');
      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey)
        });
      }

      await apiFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({
          profileId: state.activeProfileId,
          subscription: subscription.toJSON()
        })
      });

      showToast('Notificaciones push activadas correctamente.', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(`No se pudo activar push: ${err.message}`, 'error');
    }
  }

  async function unsubscribeFromPush() {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const endpoint = sub ? sub.endpoint : null;
      if (sub) await sub.unsubscribe();

      await apiFetch('/api/push/unsubscribe', {
        method: 'POST',
        body: JSON.stringify({ profileId: state.activeProfileId, endpoint })
      });
      showToast('Recordatorios desactivados en este dispositivo.', 'info');
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function sendTestPush() {
    try {
      const res = await apiFetch('/api/push/test', {
        method: 'POST',
        body: JSON.stringify({ profileId: state.activeProfileId })
      });
      if (res.ok) {
        showToast('Notificación de prueba enviada. Revisa las alertas del sistema.', 'success');
      } else {
        showToast('No se pudo entregar la notificación push. Verifica los permisos.', 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // ================= PROFILE MODAL & ACTIONS =================
  async function switchProfile(profileId) {
    state.activeProfileId = profileId;
    safeStorage.setItem('ccse_active_profile_id', String(profileId));
    closeProfileModal();
    await loadDashboard();
    showToast(`Perfil activo: ${state.dashboard?.profile?.name || ''}.`, 'success');
  }

  async function deleteProfile(profileId) {
    if (!confirm('¿Confirmas la eliminación de este perfil y su historial local?')) return;
    try {
      await apiFetch(`/api/profiles/${profileId}`, { method: 'DELETE' });
      state.profiles = state.profiles.filter((p) => p.id !== profileId);
      if (state.activeProfileId === profileId && state.profiles.length > 0) {
        state.activeProfileId = state.profiles[0].id;
        safeStorage.setItem('ccse_active_profile_id', String(state.activeProfileId));
      }
      await loadDashboard();
      showToast('Perfil eliminado.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openProfileModal(showCreateForm = false) {
    const modal = document.getElementById('profile-modal');
    const content = document.getElementById('profile-modal-content');
    let selectedAvatar = AVATARS[0];
    let selectedColor = COLORS[0];

    function renderModal(creating) {
      if (!creating) {
        content.innerHTML = `
          <div class="section-header">
            <h2 class="section-title" id="profile-modal-title">${ico('users', 18)} Mi cuenta y perfiles</h2>
            <button class="btn btn-ghost btn-sm" id="close-profile-modal" aria-label="Cerrar">${ico('x', 16)}</button>
          </div>
          ${
            !state.user
              ? `<div class="auth-inline-msg is-info" style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                   <span>Aún estudias como invitado en este dispositivo.</span>
                   <button type="button" class="btn btn-primary btn-sm" id="btn-prof-open-auth">Registrar mi cuenta</button>
                 </div>`
              : `<div class="auth-inline-msg is-info">
                   Cuenta vinculada: <strong>${escapeHtml(state.user.nombre)} ${escapeHtml(state.user.apellidos)}</strong> (${escapeHtml(state.user.email)})
                 </div>`
          }
          <div class="profile-list" style="margin-bottom:14px;">
            ${state.profiles
              .map(
                (p) => `
                <button class="profile-row ${p.id === state.activeProfileId ? 'active' : ''}" data-select-pid="${p.id}" style="width:100%; text-align:left;">
                  <div style="display:flex; align-items:center; gap:12px;">
                    <span class="profile-avatar" style="width:38px; height:38px; background:${p.color}">${CCSEIcons.avatarIcon(p.avatar, 19)}</span>
                    <div>
                      <strong>${escapeHtml(p.name)}</strong>
                      <div class="muted" style="font-size:0.79rem;">Racha ${formatDays(p.streak_current)} · ${p.xp} XP</div>
                    </div>
                  </div>
                  <span style="font-size:0.82rem; font-weight:700; color:var(--primary); display:inline-flex; align-items:center; gap:4px;">
                    ${p.id === state.activeProfileId ? `${ico('check', 15)} Activo` : `Entrar ${ico('arrowRight', 14)}`}
                  </span>
                </button>
              `
              )
              .join('')}
          </div>
          <button class="btn btn-secondary btn-lg" id="btn-modal-go-create">${ico('plus', 16)} Añadir otro perfil en este dispositivo</button>
        `;

        document.getElementById('close-profile-modal').addEventListener('click', closeProfileModal);
        const profAuthBtn = document.getElementById('btn-prof-open-auth');
        if (profAuthBtn) {
          profAuthBtn.addEventListener('click', () => {
            closeProfileModal();
            openAuthModal('register');
          });
        }
        document.getElementById('btn-modal-go-create').addEventListener('click', () => renderModal(true));
        content.querySelectorAll('[data-select-pid]').forEach((btn) => {
          btn.addEventListener('click', () => switchProfile(Number(btn.dataset.selectPid)));
        });
      } else {
        content.innerHTML = `
          <div class="section-header">
            <h2 class="section-title" id="profile-modal-title">${ico('user', 18)} Nuevo perfil local</h2>
            <button class="btn btn-ghost btn-sm" id="close-profile-modal" aria-label="Cerrar">${ico('x', 16)}</button>
          </div>
          <form id="create-profile-form">
            <div class="form-row">
              <label for="new-profile-name" style="font-weight:700; font-size:0.85rem;">Nombre</label>
              <input id="new-profile-name" class="form-input" type="text" placeholder="Ej. Nombre del estudiante..." maxlength="32" required />
            </div>
            <div class="form-row">
              <label style="font-weight:700; font-size:0.85rem;">Icono de perfil</label>
              <div class="avatar-picker">
                ${AVATARS.map(
                  (a) => `<button type="button" class="avatar-choice ${a === selectedAvatar ? 'active' : ''}" data-av="${a}">${CCSEIcons.avatarIcon(a, 19)}</button>`
                ).join('')}
              </div>
            </div>
            <div class="form-row">
              <label style="font-weight:700; font-size:0.85rem;">Color distintivo</label>
              <div class="avatar-picker">
                ${COLORS.map(
                  (c) => `<button type="button" class="avatar-choice ${c === selectedColor ? 'active' : ''}" data-col="${c}" style="background:${c}; color:#fff; border-color:${c};">${c === selectedColor ? ico('check', 16) : ''}</button>`
                ).join('')}
              </div>
            </div>
            <div class="form-row">
              <label for="new-profile-goal" style="font-weight:700; font-size:0.85rem;">Meta diaria</label>
              <select id="new-profile-goal" class="form-input">
                <option value="10">Relajado — 5 min / 10 preguntas</option>
                <option value="20">Normal — 10 min / 20 preguntas</option>
                <option value="30">Intenso — 15 min / 30 preguntas</option>
              </select>
            </div>
            <div style="display:flex; gap:10px; margin-top:16px;">
              <button type="button" class="btn btn-secondary" id="btn-cancel-create" style="flex:1;">Volver</button>
              <button type="submit" class="btn btn-primary" style="flex:1.4;">Crear perfil</button>
            </div>
          </form>
        `;

        document.getElementById('close-profile-modal').addEventListener('click', closeProfileModal);
        document.getElementById('btn-cancel-create').addEventListener('click', () => renderModal(false));
        content.querySelectorAll('[data-av]').forEach((b) => {
          b.addEventListener('click', () => {
            selectedAvatar = b.dataset.av;
            content.querySelectorAll('[data-av]').forEach((x) => x.classList.toggle('active', x.dataset.av === selectedAvatar));
          });
        });
        content.querySelectorAll('[data-col]').forEach((b) => {
          b.addEventListener('click', () => {
            selectedColor = b.dataset.col;
            content.querySelectorAll('[data-col]').forEach((x) => {
              const active = x.dataset.col === selectedColor;
              x.classList.toggle('active', active);
              x.innerHTML = active ? ico('check', 16) : '';
            });
          });
        });
        document.getElementById('create-profile-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = document.getElementById('new-profile-name').value.trim();
          const dailyGoal = Number(document.getElementById('new-profile-goal').value);
          if (!name) return;
          try {
            const res = await apiFetch('/api/profiles', {
              method: 'POST',
              body: JSON.stringify({
                name,
                avatar: selectedAvatar,
                color: selectedColor,
                daily_goal_questions: dailyGoal,
                owner_key: getDeviceOwnerKey(),
                user_id: state.user?.id || null
              })
            });
            state.profiles.push(res.profile);
            await switchProfile(res.profile.id);
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    }

    renderModal(showCreateForm);
    modal.classList.remove('hidden');
  }

  function closeProfileModal() {
    document.getElementById('profile-modal').classList.add('hidden');
  }

  // ================= HIGH-DPI IMAGE LIGHTBOX WITH ZOOM =================
  function applyLightboxZoom() {
    const img = document.getElementById('lightbox-img');
    const zoomBtn = document.getElementById('lightbox-zoom-btn');
    img.classList.remove('zoom-150', 'zoom-220');
    if (state.lightboxZoomLevel === 1) {
      img.classList.add('zoom-150');
      zoomBtn.innerHTML = `${ico('zoomIn', 14)} Zoom 220%`;
    } else if (state.lightboxZoomLevel === 2) {
      img.classList.add('zoom-220');
      zoomBtn.innerHTML = `${ico('zoomOut', 14)} Ajustar`;
    } else {
      zoomBtn.innerHTML = `${ico('zoomIn', 14)} Zoom 150%`;
    }
  }

  function openLightbox(src, alt) {
    const modal = document.getElementById('lightbox-modal');
    const img = document.getElementById('lightbox-img');
    const caption = document.getElementById('lightbox-caption');
    img.src = src;
    img.alt = alt || 'Recurso visual educativo original';
    caption.textContent = alt || '';
    state.lightboxZoomLevel = 0;
    applyLightboxZoom();
    modal.classList.remove('hidden');
  }

  function closeLightbox() {
    document.getElementById('lightbox-modal').classList.add('hidden');
  }

  // ================= QUICK AUTH, PASSWORD RECOVERY, PAYWALL (14,99 €) & LEGAL MODALS =================
  function openAuthModal(initialTab = 'register', onSuccess = null, prefill = {}) {
    const modal = document.getElementById('auth-modal');
    const content = document.getElementById('auth-modal-content');
    let mode = ['login', 'forgot', 'reset'].includes(initialTab) ? initialTab : 'register';
    let provider = state.user?.auth_provider || 'email';
    const draft = {
      nombre: state.user?.nombre || '',
      apellidos: state.user?.apellidos || '',
      email: prefill.email || state.user?.email || '',
      telefono: state.user?.telefono || '',
      password: '',
      resetCode: prefill.code || ''
    };

    function syncDraftFromDom() {
      const n = document.getElementById('reg-nombre');
      const a = document.getElementById('reg-apellidos');
      const e = document.getElementById('reg-email') || document.getElementById('login-email') || document.getElementById('forgot-email') || document.getElementById('reset-email');
      const t = document.getElementById('reg-telefono');
      const p = document.getElementById('reg-password') || document.getElementById('login-password');
      const c = document.getElementById('reset-code');
      if (n) draft.nombre = n.value;
      if (a) draft.apellidos = a.value;
      if (e) draft.email = e.value;
      if (t) draft.telefono = t.value;
      if (p) draft.password = p.value;
      if (c) draft.resetCode = c.value;
    }

    function setInlineMessage(msg, type = 'error') {
      const box = document.getElementById('auth-inline-msg');
      if (!box) return;
      if (!msg) {
        box.className = 'hidden';
        box.textContent = '';
        return;
      }
      box.className = `auth-inline-msg is-${type}`;
      box.textContent = msg;
    }

    function providerLabelText(p) {
      if (p === 'google') return 'Google / Gmail · completa tus datos y crea tu contraseña';
      if (p === 'apple') return 'Apple / iPhone · completa tus datos y crea tu contraseña';
      return 'Correo electrónico · completa tus datos y crea tu contraseña';
    }

    function render() {
      if (mode === 'forgot') {
        content.innerHTML = `
          <div class="section-header">
            <h2 class="section-title" id="auth-modal-title">${ico('lock', 18)} Recuperar contraseña</h2>
            <button class="btn btn-ghost btn-sm" id="close-auth-modal" aria-label="Cerrar">${ico('x', 16)}</button>
          </div>
          <p class="muted" style="margin:0 0 14px; font-size:0.84rem;">
            Introduce tu correo electrónico y te enviaremos un código temporal de 6 dígitos para crear una nueva contraseña.
          </p>
          <form id="auth-forgot-form" novalidate>
            <div class="form-row">
              <label for="forgot-email" style="font-weight:700; font-size:0.84rem;">Correo electrónico</label>
              <input id="forgot-email" class="form-input" type="email" required placeholder="tu@correo.com" value="${escapeHtml(draft.email)}" />
            </div>
            ${honeypotFieldHtml('forgot-hp')}
            <div id="turnstile-forgot" style="margin:8px 0;"></div>
            <div id="auth-inline-msg" class="hidden" role="alert"></div>
            <button type="submit" class="btn btn-primary btn-lg" id="btn-forgot-submit" style="margin-top:8px;">
              ${ico('mail', 16)} Enviar código de recuperación
            </button>
          </form>
          <div style="display:flex; justify-content:space-between; margin-top:14px; flex-wrap:wrap; gap:8px;">
            <button type="button" class="footer-link-btn" id="btn-goto-reset-code">Ya tengo mi código de 6 dígitos</button>
            <button type="button" class="footer-link-btn" id="btn-back-login">Volver a iniciar sesión</button>
          </div>
        `;

        let forgotTurnstileToken = '';
        mountTurnstileIfEnabled('turnstile-forgot', (tok) => {
          forgotTurnstileToken = tok;
        });

        document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
        document.getElementById('btn-back-login').addEventListener('click', () => {
          syncDraftFromDom();
          mode = 'login';
          render();
        });
        document.getElementById('btn-goto-reset-code').addEventListener('click', () => {
          syncDraftFromDom();
          mode = 'reset';
          render();
        });
        document.getElementById('auth-forgot-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          syncDraftFromDom();
          setInlineMessage('');
          const email = draft.email.trim();
          const website_hp = document.getElementById('forgot-hp')?.value || '';
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setInlineMessage('Introduce un correo electrónico válido.');
            return;
          }
          const btn = document.getElementById('btn-forgot-submit');
          btn.disabled = true;
          btn.textContent = 'Enviando código...';
          try {
            const res = await apiFetch('/api/auth/forgot-password', {
              method: 'POST',
              body: JSON.stringify({ email, website_hp, turnstileToken: forgotTurnstileToken })
            });
            mode = 'reset';
            render();
            setInlineMessage(res.message || 'Código enviado. Introdúcelo abajo junto con tu nueva contraseña.', 'info');
          } catch (err) {
            setInlineMessage(err.message);
            btn.disabled = false;
            btn.innerHTML = `${ico('mail', 16)} Enviar código de recuperación`;
          }
        });
        return;
      }

      if (mode === 'reset') {
        content.innerHTML = `
          <div class="section-header">
            <h2 class="section-title" id="auth-modal-title">${ico('lock', 18)} Nueva contraseña</h2>
            <button class="btn btn-ghost btn-sm" id="close-auth-modal" aria-label="Cerrar">${ico('x', 16)}</button>
          </div>
          <p class="muted" style="margin:0 0 14px; font-size:0.84rem;">
            Introduce el código temporal de 6 dígitos enviado a tu correo (o facilitado por soporte) y elige una nueva contraseña.
          </p>
          <form id="auth-reset-form" novalidate>
            <div class="form-row">
              <label for="reset-email" style="font-weight:700; font-size:0.84rem;">Correo electrónico</label>
              <input id="reset-email" class="form-input" type="email" required placeholder="tu@correo.com" value="${escapeHtml(draft.email)}" />
            </div>
            <div class="form-row">
              <label for="reset-code" style="font-weight:700; font-size:0.84rem;">Código temporal (6 dígitos)</label>
              <input id="reset-code" class="form-input" type="text" inputmode="numeric" maxlength="6" placeholder="Ej. 482915" value="${escapeHtml(draft.resetCode)}" required />
            </div>
            <div class="form-row">
              <label for="reset-new-pass" style="font-weight:700; font-size:0.84rem;">Nueva contraseña (mín. 6 caracteres)</label>
              <input id="reset-new-pass" class="form-input" type="password" minlength="6" autocomplete="new-password" placeholder="••••••••" required />
            </div>
            <div id="auth-inline-msg" class="hidden" role="alert"></div>
            <button type="submit" class="btn btn-primary btn-lg" id="btn-reset-submit" style="margin-top:8px;">
              Guardar nueva contraseña y acceder
            </button>
          </form>
          <div style="display:flex; justify-content:space-between; margin-top:14px; flex-wrap:wrap; gap:8px;">
            <button type="button" class="footer-link-btn" id="btn-resend-code">Solicitar otro código</button>
            <button type="button" class="footer-link-btn" id="btn-back-login">Volver a iniciar sesión</button>
          </div>
        `;

        document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
        document.getElementById('btn-resend-code').addEventListener('click', () => {
          syncDraftFromDom();
          mode = 'forgot';
          render();
        });
        document.getElementById('btn-back-login').addEventListener('click', () => {
          syncDraftFromDom();
          mode = 'login';
          render();
        });
        document.getElementById('auth-reset-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          setInlineMessage('');
          const email = document.getElementById('reset-email').value.trim();
          const code = document.getElementById('reset-code').value.replace(/\s+/g, '');
          const newPassword = document.getElementById('reset-new-pass').value;
          if (!/^\d{6}$/.test(code)) {
            setInlineMessage('Introduce el código de 6 dígitos.');
            return;
          }
          if (newPassword.length < 6) {
            setInlineMessage('La contraseña debe tener al menos 6 caracteres.');
            return;
          }
          const btn = document.getElementById('btn-reset-submit');
          btn.disabled = true;
          btn.textContent = 'Actualizando contraseña...';
          try {
            const res = await apiFetch('/api/auth/reset-password', {
              method: 'POST',
              body: JSON.stringify({ email, code, newPassword, ownerKey: getDeviceOwnerKey() })
            });
            saveUserCache(res.user);
            if (res.profileId) {
              state.activeProfileId = res.profileId;
              safeStorage.setItem('ccse_active_profile_id', String(res.profileId));
            }
            closeAuthModal();
            await loadInitialData();
            showToast('Contraseña actualizada correctamente. ¡Bienvenido de nuevo!', 'success');
            if (typeof onSuccess === 'function') onSuccess(res.user);
          } catch (err) {
            setInlineMessage(err.message);
            btn.disabled = false;
            btn.textContent = 'Guardar nueva contraseña y acceder';
          }
        });
        return;
      }

      if (mode === 'login') {
        content.innerHTML = `
          <div class="section-header">
            <h2 class="section-title" id="auth-modal-title">${ico('user', 18)} Acceder a tu cuenta</h2>
            <button class="btn btn-ghost btn-sm" id="close-auth-modal" aria-label="Cerrar">${ico('x', 16)}</button>
          </div>
          <p class="muted" style="margin:0 0 14px; font-size:0.84rem;">
            Introduce tu correo y contraseña para recuperar tu progreso y acceso en este dispositivo.
          </p>
          <form id="auth-login-form" novalidate>
            <div class="form-row">
              <label for="login-email" style="font-weight:700; font-size:0.84rem;">Correo electrónico</label>
              <input id="login-email" class="form-input" type="email" required autocomplete="email" placeholder="tu@correo.com" value="${escapeHtml(draft.email || state.user?.email || '')}" />
            </div>
            <div class="form-row">
              <label for="login-password" style="font-weight:700; font-size:0.84rem;">Contraseña</label>
              <input id="login-password" class="form-input" type="password" required autocomplete="current-password" placeholder="••••••••" />
            </div>
            <div style="text-align:right; margin:-4px 0 10px;">
              <button type="button" class="footer-link-btn" id="btn-auth-forgot" style="font-size:0.8rem;">¿Olvidaste tu contraseña?</button>
            </div>
            <div id="auth-inline-msg" class="hidden" role="alert"></div>
            <button type="submit" class="btn btn-primary btn-lg" id="btn-login-submit" style="margin-top:4px;">Acceder</button>
          </form>
          <div style="text-align:center; margin-top:14px;">
            <button type="button" class="footer-link-btn" id="btn-auth-switch-register">¿No tienes cuenta? Crear cuenta ahora</button>
          </div>
        `;

        document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
        document.getElementById('btn-auth-forgot').addEventListener('click', () => {
          syncDraftFromDom();
          mode = 'forgot';
          render();
        });
        document.getElementById('btn-auth-switch-register').addEventListener('click', () => {
          syncDraftFromDom();
          mode = 'register';
          render();
        });
        document.getElementById('auth-login-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          setInlineMessage('');
          const email = document.getElementById('login-email').value.trim();
          const password = document.getElementById('login-password').value;
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setInlineMessage('Introduce un correo electrónico válido (ej. nombre@correo.com).');
            return;
          }
          if (!password) {
            setInlineMessage('Introduce tu contraseña.');
            return;
          }
          const submitBtn = document.getElementById('btn-login-submit');
          submitBtn.disabled = true;
          submitBtn.textContent = 'Verificando...';
          try {
            const res = await apiFetch('/api/auth/login', {
              method: 'POST',
              body: JSON.stringify({
                email,
                password,
                ownerKey: getDeviceOwnerKey(),
                partnerCode: safeStorage.getItem('ccse_partner_code') || ''
              })
            });
            saveUserCache(res.user);
            if (res.profileId) {
              state.activeProfileId = res.profileId;
              safeStorage.setItem('ccse_active_profile_id', String(res.profileId));
            }
            closeAuthModal();
            await loadInitialData();
            showToast(`Sesión iniciada como ${res.user.nombre} ${res.user.apellidos}.`, 'success');
            if (typeof onSuccess === 'function') onSuccess(res.user);
          } catch (err) {
            setInlineMessage(err.message);
            showToast(err.message, 'error');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Acceder';
          }
        });
        return;
      }

      content.innerHTML = `
        <div class="section-header">
          <h2 class="section-title" id="auth-modal-title">${ico('user', 18)} Crear tu cuenta</h2>
          <button class="btn btn-ghost btn-sm" id="close-auth-modal" aria-label="Cerrar">${ico('x', 16)}</button>
        </div>
        <p class="muted" style="margin:0 0 12px; font-size:0.83rem;">
          Guarda tu progreso y protege tu acceso con contraseña para entrar desde cualquier dispositivo.
        </p>

        <div class="oauth-stack">
          <button type="button" class="btn btn-oauth ${provider === 'google' ? 'active-provider' : ''}" data-oauth="google">
            ${ico('google', 16)} Continuar con Google / Gmail
          </button>
          <button type="button" class="btn btn-oauth is-apple ${provider === 'apple' ? 'active-provider' : ''}" data-oauth="apple">
            ${ico('apple', 17)} Continuar con Apple / iPhone
          </button>
          <button type="button" class="btn btn-oauth ${provider === 'email' ? 'active-provider' : ''}" data-oauth="email">
            ${ico('mail', 16)} Continuar con correo electrónico
          </button>
        </div>

        <div class="auth-divider" id="auth-provider-divider">${providerLabelText(provider)}</div>

        <form id="auth-register-form" novalidate>
          <div class="form-grid-2">
            <div class="form-row">
              <label for="reg-nombre" style="font-weight:700; font-size:0.84rem;">Nombre</label>
              <input id="reg-nombre" class="form-input" type="text" required maxlength="60" autocomplete="given-name" placeholder="Ej. Natalia" value="${escapeHtml(draft.nombre)}" />
            </div>
            <div class="form-row">
              <label for="reg-apellidos" style="font-weight:700; font-size:0.84rem;">Apellidos</label>
              <input id="reg-apellidos" class="form-input" type="text" required maxlength="80" autocomplete="family-name" placeholder="Ej. García López" value="${escapeHtml(draft.apellidos)}" />
            </div>
          </div>
          <div class="form-row">
            <label for="reg-email" style="font-weight:700; font-size:0.84rem;">Correo electrónico</label>
            <input id="reg-email" class="form-input" type="email" required autocomplete="email" placeholder="tu@correo.com" value="${escapeHtml(draft.email)}" />
          </div>
          <div class="form-grid-2">
            <div class="form-row">
              <label for="reg-telefono" style="font-weight:700; font-size:0.84rem;">Teléfono</label>
              <input id="reg-telefono" class="form-input" type="tel" required autocomplete="tel" placeholder="+34 600 000 000" value="${escapeHtml(draft.telefono)}" />
            </div>
            <div class="form-row">
              <label for="reg-password" style="font-weight:700; font-size:0.84rem;">Contraseña (mín. 6)</label>
              <input id="reg-password" class="form-input" type="password" required minlength="6" autocomplete="new-password" placeholder="••••••••" value="${escapeHtml(draft.password)}" />
            </div>
          </div>
          ${honeypotFieldHtml('reg-hp')}
          <div id="turnstile-register" style="margin:6px 0;"></div>
          <div id="auth-inline-msg" class="hidden" role="alert"></div>
          <button type="submit" class="btn btn-primary btn-lg" id="btn-reg-submit" style="margin-top:6px;">Guardar y continuar</button>
        </form>

        <div style="text-align:center; margin-top:12px;">
          <button type="button" class="footer-link-btn" id="btn-auth-switch-login">¿Ya tienes cuenta? Iniciar sesión</button>
        </div>
      `;

      let regTurnstileToken = '';
      mountTurnstileIfEnabled('turnstile-register', (tok) => {
        regTurnstileToken = tok;
      });

      document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
      document.getElementById('btn-auth-switch-login').addEventListener('click', () => {
        syncDraftFromDom();
        mode = 'login';
        render();
      });

      const formEl = document.getElementById('auth-register-form');

      content.querySelectorAll('[data-oauth]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          syncDraftFromDom();
          provider = btn.dataset.oauth;
          content.querySelectorAll('[data-oauth]').forEach((b) => {
            b.classList.toggle('active-provider', b.dataset.oauth === provider);
          });
          const divEl = document.getElementById('auth-provider-divider');
          if (divEl) divEl.textContent = providerLabelText(provider);

          if (provider === 'google' || provider === 'apple') {
            try {
              await apiFetch(`/api/auth/oauth/${provider}`);
            } catch {
              /* Continuar con captura local */
            }
          }

          if (draft.nombre.trim() && draft.apellidos.trim() && draft.email.trim() && draft.telefono.trim() && draft.password.length >= 6) {
            formEl.requestSubmit();
            return;
          }

          setInlineMessage(
            provider === 'email'
              ? 'Completa tus datos y tu contraseña abajo y pulsa «Guardar y continuar».'
              : `Proveedor ${provider === 'google' ? 'Google / Gmail' : 'Apple / iPhone'} seleccionado. Completa tus datos y contraseña abajo.`,
            'info'
          );

          const firstEmpty = ['reg-nombre', 'reg-apellidos', 'reg-email', 'reg-telefono', 'reg-password']
            .map((id) => document.getElementById(id))
            .find((el) => el && !el.value.trim());
          if (firstEmpty) {
            firstEmpty.focus();
            firstEmpty.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
      });

      formEl.addEventListener('submit', async (e) => {
        e.preventDefault();
        syncDraftFromDom();
        setInlineMessage('');

        const payload = {
          nombre: draft.nombre.trim(),
          apellidos: draft.apellidos.trim(),
          email: draft.email.trim(),
          telefono: draft.telefono.trim(),
          password: draft.password,
          auth_provider: provider,
          preguntas_gratis_usadas: getFreeQuestionsUsed(),
          ownerKey: getDeviceOwnerKey(),
          activeProfileId: state.activeProfileId,
          partnerSlug: state.partner?.slug || safeStorage.getItem('ccse_partner_slug') || '',
          partnerCode: safeStorage.getItem('ccse_partner_code') || '',
          website_hp: document.getElementById('reg-hp')?.value || '',
          turnstileToken: regTurnstileToken
        };

        if (payload.nombre.length < 2) {
          setInlineMessage('Introduce tu nombre (mínimo 2 caracteres).');
          document.getElementById('reg-nombre').focus();
          return;
        }
        if (payload.apellidos.length < 1) {
          setInlineMessage('Introduce tus apellidos.');
          document.getElementById('reg-apellidos').focus();
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
          setInlineMessage('Introduce un correo electrónico válido (ej. nombre@correo.com).');
          document.getElementById('reg-email').focus();
          return;
        }
        if (payload.telefono.replace(/\D/g, '').length < 6) {
          setInlineMessage('Introduce un teléfono válido (al menos 6 dígitos).');
          document.getElementById('reg-telefono').focus();
          return;
        }
        if (payload.password.length < 6) {
          setInlineMessage('Crea una contraseña de al menos 6 caracteres para proteger tu cuenta.');
          document.getElementById('reg-password').focus();
          return;
        }

        const submitBtn = document.getElementById('btn-reg-submit');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Guardando cuenta...';

        try {
          const res = await apiFetch('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          saveUserCache(res.user);
          if (res.profileId) {
            state.activeProfileId = res.profileId;
            safeStorage.setItem('ccse_active_profile_id', String(res.profileId));
          }
          closeAuthModal();
          await loadInitialData();
          showToast(`Cuenta registrada correctamente para ${res.user.nombre} ${res.user.apellidos}.`, 'success');
          if (typeof onSuccess === 'function') onSuccess(res.user);
        } catch (err) {
          setInlineMessage(err.message);
          showToast(err.message, 'error');
          submitBtn.disabled = false;
          submitBtn.textContent = 'Guardar y continuar';
        }
      });
    }

    render();
    modal.classList.remove('hidden');
  }

  function closeAuthModal() {
    document.getElementById('auth-modal').classList.add('hidden');
  }

  function openPaywallModal(trigger = 'question6') {
    const modal = document.getElementById('paywall-modal');
    const content = document.getElementById('paywall-modal-content');
    const partner = getActivePartner();
    const sponsored = isSponsoredFirmPartner();
    const savedCode = safeStorage.getItem('ccse_partner_code') || '';

    const subtitle = sponsored
      ? `Tu despacho colaborador (${escapeHtml(partner.firm_name)}) incluye el acceso completo para sus clientes. Introduce el código que te facilitó tu despacho para activarlo sin coste.`
      : trigger === 'simulacro'
      ? 'El Simulacro completo (25 preguntas · 45 minutos) forma parte del Pack Completo.'
      : trigger === 'question6' || trigger === 'limit'
      ? 'Has completado las 5 preguntas gratuitas de prueba. Desbloquea el acceso completo para continuar con el banco de 300 preguntas.'
      : 'Accede a todo el contenido de preparación CCSE 2026 sin límites ni cuotas recurrentes.';

    content.innerHTML = sponsored
      ? `
      <div class="section-header" style="margin-bottom:8px;">
        <span class="badge badge-primary">${ico('briefcase', 13)} LICENCIA · ${escapeHtml(partner.firm_name).toUpperCase()}</span>
        <button class="btn btn-ghost btn-sm" id="close-paywall-modal" aria-label="Cerrar">${ico('x', 16)}</button>
      </div>

      <h2 class="section-title" id="paywall-modal-title" style="font-size:1.22rem; margin-bottom:6px;">
        Activa tu acceso incluido por tu despacho
      </h2>
      <p class="muted" style="margin:0 0 14px; font-size:0.86rem;">${subtitle}</p>

      <div class="paywall-test-box" id="paywall-coupon-box" style="margin-top:0;">
        <div style="font-size:0.8rem; font-weight:600; color:var(--ink);">Código de activación de ${escapeHtml(partner.firm_name)}</div>
        <div class="paywall-test-row" style="margin-top:8px;">
          <input type="text" id="paywall-coupon-code" class="form-input" placeholder="Introduce el código de tu despacho" value="${escapeHtml(savedCode)}" autocomplete="off" />
          <button type="button" class="btn btn-primary btn-sm" id="btn-paywall-apply-code">Activar acceso</button>
        </div>
      </div>

      ${
        !state.user
          ? `<button type="button" class="btn btn-secondary btn-lg" id="btn-paywall-register" style="margin-top:12px;">
               ${ico('user', 16)} Crear mi cuenta antes de activar
             </button>`
          : `<p class="muted" style="text-align:center; font-size:0.78rem; margin:10px 0 0;">Cuenta activa: ${escapeHtml(state.user.email)}</p>`
      }

      <div style="text-align:center; margin-top:16px; padding-top:12px; border-top:1px solid var(--border);">
        <button type="button" class="footer-link-btn" id="btn-paywall-checkout" style="font-size:0.78rem;">
          ¿No eres cliente del despacho? Adquirir Pack Completo particular (14,99 € pago único)
        </button>
      </div>
      <button type="button" class="hidden" id="btn-toggle-coupon-box"></button>
    `
      : `
      <div class="section-header" style="margin-bottom:8px;">
        <span class="badge badge-primary">${ico('shield', 13)} PACK COMPLETO · PAGO ÚNICO</span>
        <button class="btn btn-ghost btn-sm" id="close-paywall-modal" aria-label="Cerrar">${ico('x', 16)}</button>
      </div>

      <h2 class="section-title" id="paywall-modal-title" style="font-size:1.22rem; margin-bottom:6px;">
        Desbloquea CCSE Studio al completo
      </h2>
      <p class="muted" style="margin:0; font-size:0.86rem;">${subtitle}</p>

      <div class="paywall-price-box">
        <div>
          <div class="paywall-price">14,99 €</div>
          <div class="paywall-price-note">Pago único · Sin mensualidades ni renovaciones</div>
        </div>
        <span class="badge badge-success">Acceso completo</span>
      </div>

      <ul class="paywall-features">
        <li>${ico('checkCircle', 16)}<span><strong>300 preguntas actualizadas al temario CCSE 2026</strong> explicadas paso a paso</span></li>
        <li>${ico('checkCircle', 16)}<span><strong>Simulacros tipo examen ilimitados</strong> (25 preguntas · 45 min · criterio APTO 15/25)</span></li>
        <li>${ico('checkCircle', 16)}<span><strong>Recursos visuales originales</strong> (mapas conceptuales vectoriales e ilustraciones IA)</span></li>
        <li>${ico('checkCircle', 16)}<span><strong>Estudio+ completo:</strong> Modo Audio, Mapa de España interactivo y Chuleta Express</span></li>
        <li>${ico('checkCircle', 16)}<span><strong>Modo 100% offline</strong> en móvil y escritorio + recordatorios diarios anti-spam</span></li>
        <li>${ico('checkCircle', 16)}<span><strong>Soporte técnico</strong> ante incidencias de la aplicación</span></li>
      </ul>

      <button type="button" class="btn btn-primary btn-lg" id="btn-paywall-checkout">
        ${ico('creditCard', 18)} Desbloquear Pack Completo — 14,99 €
      </button>

      ${
        !state.user
          ? `<button type="button" class="btn btn-secondary btn-lg" id="btn-paywall-register" style="margin-top:8px;">
               ${ico('user', 16)} Crear cuenta / Iniciar sesión antes de pagar
             </button>`
          : `<p class="muted" style="text-align:center; font-size:0.78rem; margin:8px 0 0;">Cuenta activa: ${escapeHtml(state.user.email)}</p>`
      }

      <div style="text-align:center; margin-top:14px;">
        <button type="button" class="footer-link-btn" id="btn-toggle-coupon-box" style="font-size:0.8rem;">
          ¿Tienes un código promocional o de despacho?
        </button>
      </div>

      <div class="paywall-test-box hidden" id="paywall-coupon-box" style="margin-top:10px;">
        <div style="font-size:0.78rem; font-weight:700; color:var(--muted);">Canjear código promocional o de despacho</div>
        <div class="paywall-test-row">
          <input type="text" id="paywall-coupon-code" class="form-input" placeholder="Introduce tu código" value="${escapeHtml(savedCode)}" autocomplete="off" />
          <button type="button" class="btn btn-secondary btn-sm" id="btn-paywall-apply-code">Canjear</button>
        </div>
      </div>
    `;

    document.getElementById('close-paywall-modal').addEventListener('click', closePaywallModal);

    const regBtn = document.getElementById('btn-paywall-register');
    if (regBtn) {
      regBtn.addEventListener('click', () => {
        closePaywallModal();
        openAuthModal('register', () => openPaywallModal(trigger));
      });
    }

    document.getElementById('btn-toggle-coupon-box').addEventListener('click', () => {
      const box = document.getElementById('paywall-coupon-box');
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) {
        document.getElementById('paywall-coupon-code').focus();
      }
    });

    document.getElementById('btn-paywall-checkout').addEventListener('click', async () => {
      if (!state.user) {
        closePaywallModal();
        openAuthModal('register', () => openPaywallModal(trigger));
        return;
      }
      try {
        const res = await apiFetch('/api/billing/checkout', {
          method: 'POST',
          body: JSON.stringify({ userId: state.user.id })
        });
        if (res.gatewayConfigured && res.checkoutUrl) {
          window.open(res.checkoutUrl, '_blank', 'noopener');
        } else {
          showToast(res.message || 'Pasarela Stripe pendiente de activar en el servidor.', 'info');
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('btn-paywall-apply-code').addEventListener('click', async () => {
      if (!state.user) {
        closePaywallModal();
        openAuthModal('register', () => openPaywallModal(trigger));
        showToast('Crea tu cuenta o inicia sesión primero para canjear un código.', 'info');
        return;
      }
      const code = document.getElementById('paywall-coupon-code').value.trim().toUpperCase();
      if (!code) {
        showToast('Introduce un código promocional.', 'error');
        return;
      }
      try {
        const res = await apiFetch('/api/billing/redeem-coupon', {
          method: 'POST',
          body: JSON.stringify({ userId: state.user.id, code })
        });
        if (res.user) saveUserCache(res.user);
        if (res.user && res.user.partner) {
          state.partner = res.user.partner;
          renderPartnerRibbon();
        }
        closePaywallModal();
        launchConfetti();
        showToast('Código promocional aplicado. ¡Pack Completo activado!', 'success');
        refreshOfflineCache(true);
        renderCurrentView();
        if (state.pendingPaywallResume) {
          const action = state.pendingPaywallResume;
          state.pendingPaywallResume = null;
          action();
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    modal.classList.remove('hidden');
  }

  function closePaywallModal() {
    document.getElementById('paywall-modal').classList.add('hidden');
  }

  function openLegalModal(docType) {
    const modal = document.getElementById('legal-modal');
    const content = document.getElementById('legal-modal-content');

    const docs = {
      terms: {
        title: 'Términos y Condiciones de Uso',
        body: `
          <h3>1. Objeto del servicio</h3>
          <p>CCSE Studio es una aplicación educativa independiente diseñada para practicar y preparar los contenidos del examen de Conocimientos Constitucionales y Socioculturales de España (CCSE).</p>
          <h3>2. Modalidad de acceso y precio (Pago único de 14,99 €)</h3>
          <ul>
            <li><strong>Prueba gratuita:</strong> Acceso sin coste a 5 preguntas interactivas con corrección inmediata y explicación.</li>
            <li><strong>Pack Completo — 14,99 € (IVA incluido):</strong> Pago único, <strong>sin cuotas mensuales, sin suscripciones recurrentes y sin renovaciones automáticas</strong>. Incluye acceso a las 300 preguntas explicadas, simulacros oficiales ilimitados, recursos visuales originales, modo offline y notificaciones diarias.</li>
          </ul>
          <h3>3. Alcance del soporte técnico</h3>
          <p>El acceso incluye <strong>soporte técnico exclusivamente ante incidencias de funcionamiento de la aplicación</strong> (instalación, acceso, sincronización o errores técnicos). En ningún caso incluye asesoría jurídica, tramitación de nacionalidad ni gestiones administrativas ante organismos públicos.</p>
          <h3>4. Uso personal y propiedad intelectual</h3>
          <p>La licencia de uso es personal e intransferible. Los diagramas vectoriales, ilustraciones generadas con IA, interfaz y código fuente de CCSE Studio son originales y están protegidos por la normativa de propiedad intelectual.</p>
        `
      },
      independence: {
        title: 'Aviso de Independencia',
        body: `
          <p><strong>CCSE Studio es una herramienta educativa independiente de estudio y apoyo.</strong> No está afiliada, patrocinada, asociada ni avalada oficialmente por el <strong>Instituto Cervantes</strong>, el Ministerio de Justicia ni ningún organismo o administración pública de España.</p>
          <h3>Sobre el contenido educativo y recursos visuales</h3>
          <ul>
            <li>El programa temático de estudio se organiza en torno a las 5 tareas públicas del examen CCSE con fines exclusivamente formativos y de práctica autónoma.</li>
            <li>Todos los mapas conceptuales vectoriales, diagramas institucionales e ilustraciones de apoyo incluidos en la aplicación son <strong>recursos originales</strong> creados específicamente para CCSE Studio, sin reproducir gráficos ni maquetación del manual oficial en PDF.</li>
            <li>Para inscripción oficial al examen, tasas, fechas de convocatoria y trámites legales de nacionalidad, consulta siempre los canales oficiales del Instituto Cervantes y del Ministerio de Justicia.</li>
          </ul>
        `
      },
      privacy: {
        title: 'Política de Privacidad',
        body: `
          <h3>1. Datos mínimos recopilados</h3>
          <p>En CCSE Studio aplicamos el principio de minimización de datos. Para crear tu cuenta únicamente solicitamos cuatro datos:</p>
          <ul>
            <li>Nombre y Apellidos</li>
            <li>Correo electrónico</li>
            <li>Teléfono de contacto</li>
          </ul>
          <h3>2. Finalidad del tratamiento</h3>
          <p>Estos datos se utilizan exclusivamente para identificar tu cuenta, recordar el desbloqueo del <strong>Pack Completo (pago único de 14,99 € sin cuotas mensuales)</strong> y atender exclusivamente solicitudes de <strong>soporte técnico por incidencias de la aplicación</strong>.</p>
          <h3>3. Almacenamiento y no cesión a terceros</h3>
          <p>Tus datos de registro y progreso se almacenan en la base de datos local de la aplicación (SQLite) y caché local de tu dispositivo (IndexedDB) para permitir el estudio offline. No vendemos ni cedemos tus datos personales a terceros con fines comerciales.</p>
          <h3>4. Derechos del usuario</h3>
          <p>Puedes ejercer en cualquier momento tus derechos de acceso, rectificación o supresión de tus datos desde la sección de Ajustes o escribiendo al canal de soporte técnico de la aplicación.</p>
        `
      }
    };

    const selected = docs[docType] || docs.terms;
    content.innerHTML = `
      <div class="section-header">
        <h2 class="section-title" id="legal-modal-title">${ico('fileText', 18)} ${selected.title}</h2>
        <button class="btn btn-ghost btn-sm" id="close-legal-modal" aria-label="Cerrar">${ico('x', 16)}</button>
      </div>
      <div class="legal-content">${selected.body}</div>
      <div style="margin-top:16px; text-align:right;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-legal-ok">Entendido</button>
      </div>
    `;

    document.getElementById('close-legal-modal').addEventListener('click', closeLegalModal);
    document.getElementById('btn-legal-ok').addEventListener('click', closeLegalModal);
    modal.classList.remove('hidden');
  }

  function closeLegalModal() {
    document.getElementById('legal-modal').classList.add('hidden');
  }

  // ================= STUDY & SIMULACRO ENGINE =================
  async function startSession(mode, tarea = null) {
    // Control del gancho gratuito (5 preguntas) y acceso al Simulacro completo
    if (!isPremiumUser()) {
      if (mode === 'simulacro') {
        state.pendingPaywallResume = () => startSession('simulacro');
        openPaywallModal('simulacro');
        return;
      }
      if (getFreeQuestionsUsed() >= FREE_QUESTION_LIMIT) {
        state.pendingPaywallResume = () => startSession(mode, tarea);
        openPaywallModal('limit');
        return;
      }
    }

    const count = mode === 'simulacro' ? 25 : mode === 'review' ? 15 : 10;
    let questions = [];

    try {
      const qs = new URLSearchParams({
        mode,
        profileId: String(state.activeProfileId),
        count: String(count)
      });
      if (tarea) qs.set('tarea', String(tarea));
      const res = await apiFetch(`/api/questions/session?${qs.toString()}`);
      questions = res.questions || [];
    } catch {
      questions = await OfflineDB.buildOfflineSession(mode, state.activeProfileId, tarea, count);
    }

    if (questions.length === 0) {
      if (mode === 'review') {
        showToast('No tienes preguntas pendientes de repaso. Prueba una lección rápida.', 'success');
      } else {
        showToast('No hay preguntas disponibles para esta sesión.', 'error');
      }
      return;
    }

    if (state.session && state.session.timerId) {
      clearInterval(state.session.timerId);
    }

    state.session = {
      mode,
      tarea,
      questions,
      index: 0,
      startedAt: Date.now(),
      remainingSeconds: mode === 'simulacro' ? 45 * 60 : null,
      timerId: null,
      answers: {},
      revealed: false,
      xpEarned: 0,
      goalJustCompleted: false,
      finished: false
    };

    if (mode === 'simulacro') {
      state.session.timerId = setInterval(() => {
        if (!state.session || state.session.finished) return;
        state.session.remainingSeconds--;
        const timerEl = document.getElementById('sim-timer-pill');
        if (timerEl) {
          timerEl.innerHTML = `${ico('clock', 14)} ${formatDuration(Math.max(0, state.session.remainingSeconds))}`;
          timerEl.classList.toggle('warning', state.session.remainingSeconds <= 300);
        }
        if (state.session.remainingSeconds <= 0) {
          clearInterval(state.session.timerId);
          showToast('Tiempo finalizado. Calculando resultados del simulacro...', 'info');
          finishSession();
        }
      }, 1000);
    }

    document.getElementById('study-arena').classList.remove('hidden');
    renderArena();
  }

  function closeArena() {
    if (state.session && !state.session.finished && Object.keys(state.session.answers).length > 0) {
      if (!confirm('¿Salir de la sesión actual? El progreso ya respondido en práctica se conserva guardado.')) {
        return;
      }
    }
    if (state.session && state.session.timerId) {
      clearInterval(state.session.timerId);
    }
    state.session = null;
    document.getElementById('study-arena').classList.add('hidden');
    loadDashboard();
  }

  function getTareaMeta(tareaId) {
    const list = state.config?.tareas || state.dashboard?.tareas || [];
    return (
      list.find((t) => t.id === tareaId) || {
        codigo: `T${tareaId}`,
        nombreCorto: `Tarea ${tareaId}`,
        color: '#1B365D',
        colorSoft: '#EDF2F8'
      }
    );
  }

  function renderArena() {
    const arena = document.getElementById('study-arena');
    const sess = state.session;
    if (!sess) return;

    if (sess.finished) {
      renderSessionSummary(arena, sess);
      return;
    }

    const q = sess.questions[sess.index];
    const isSim = sess.mode === 'simulacro';
    const tareaMeta = getTareaMeta(q.tarea);
    const currentAns = sess.answers[sess.index];
    const progressPct = Math.round(((sess.index + (currentAns && !isSim ? 1 : 0)) / sess.questions.length) * 100);
    const answeredCount = Object.keys(sess.answers).length;

    const imageBlock = q.imagen
      ? `
        <div class="visual-resource-card">
          <div class="visual-resource-header">
            <span class="visual-resource-label">${ico('image', 15)} Recurso visual educativo original</span>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-zoom-img" style="padding:3px 9px; min-height:28px;">
              ${ico('zoomIn', 14)} Ampliar
            </button>
          </div>
          <button type="button" class="visual-resource-btn" id="btn-zoom-img-wrap" aria-label="Ampliar recurso visual educativo">
            <img class="visual-resource-img" src="/${escapeHtml(q.imagen)}" alt="${escapeHtml(q.imagen_alt || 'Recurso visual educativo original')}" loading="eager" decoding="async" />
          </button>
        </div>
      `
      : '';

    const letters = ['A', 'B', 'C'];

    arena.innerHTML = `
      <div class="arena-topbar">
        <div class="arena-topbar-inner">
          <button class="btn btn-ghost btn-sm" id="btn-exit-arena" aria-label="Salir de la sesión">${ico('x', 18)}</button>
          <div class="arena-progress-bar" aria-hidden="true">
            <div class="arena-progress-fill" style="width:${progressPct}%"></div>
          </div>
          <span class="arena-counter">${sess.index + 1} / ${sess.questions.length}</span>
          ${
            isSim
              ? `<span id="sim-timer-pill" class="timer-pill ${sess.remainingSeconds <= 300 ? 'warning' : ''}">${ico('clock', 14)} ${formatDuration(sess.remainingSeconds)}</span>`
              : ''
          }
        </div>
        ${
          isSim
            ? `
          <div class="sim-nav-strip" role="navigation" aria-label="Navegación rápida de preguntas del simulacro">
            ${sess.questions
              .map((_, i) => {
                const cls = i === sess.index ? 'current' : sess.answers[i] ? 'answered' : '';
                return `<button class="sim-nav-dot ${cls}" data-jump="${i}" aria-label="Ir a pregunta ${i + 1}">${i + 1}</button>`;
              })
              .join('')}
          </div>
        `
            : ''
        }
      </div>

      <div class="arena-body">
        <div class="question-meta">
          <span class="badge" style="background:${tareaMeta.colorSoft}; color:${tareaMeta.color};">
            ${tareaMeta.codigo} · ${escapeHtml(tareaMeta.nombreCorto)}
          </span>
          <span class="muted" style="font-size:0.78rem; font-weight:700;">Ref. #${q.id}</span>
          ${q.isReviewItem ? `<span class="badge badge-danger">${ico('refresh', 12)} Repaso inteligente</span>` : ''}
        </div>

        <h1 class="question-text">${escapeHtml(q.pregunta)}</h1>

        ${imageBlock}

        <div class="options-list" role="radiogroup" aria-label="Opciones de respuesta">
          ${q.opciones
            .map((opt, idx) => {
              let cls = 'option-btn';
              if (isSim) {
                if (currentAns && currentAns.selectedIndex === idx) cls += ' selected';
              } else if (sess.revealed && currentAns) {
                if (idx === q.respuesta_correcta) cls += ' correct';
                else if (idx === currentAns.selectedIndex && !currentAns.isCorrect) cls += ' wrong';
              }
              return `
                <button
                  type="button"
                  class="${cls}"
                  data-opt="${idx}"
                  ${!isSim && sess.revealed ? 'disabled' : ''}
                >
                  <span class="option-key">${idx + 1}</span>
                  <span><strong>${letters[idx]})</strong> ${escapeHtml(opt)}</span>
                </button>
              `;
            })
            .join('')}
        </div>

        <p class="kbd-hint">
          Atajos de teclado: ${q.opciones.length === 2 ? '<kbd>1</kbd> <kbd>2</kbd>' : '<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>'} para responder ·
          ${isSim ? '<kbd>←</kbd> <kbd>→</kbd> para navegar entre preguntas' : '<kbd>Enter</kbd> o <kbd>→</kbd> para continuar'}
        </p>
      </div>

      ${
        !isSim && sess.revealed && currentAns
          ? `
        <div class="feedback-drawer ${currentAns.isCorrect ? 'is-correct' : 'is-wrong'}" role="status" aria-live="polite">
          <div class="feedback-inner">
            <div>
              <h2 class="feedback-heading" style="color:${currentAns.isCorrect ? 'var(--success-dark)' : 'var(--danger-dark)'};">
                ${
                  currentAns.isCorrect
                    ? `${ico('checkCircle', 18)} Respuesta correcta · +10 XP`
                    : `${ico('xCircle', 18)} Incorrecta · La opción correcta es ${letters[q.respuesta_correcta]})`
                }
              </h2>
              <p class="feedback-exp">
                ${escapeHtml(q.explicacion_corta || `Respuesta correcta: ${q.opciones[q.respuesta_correcta]}`)}
              </p>
            </div>
            <button class="btn ${currentAns.isCorrect ? 'btn-success' : 'btn-primary'}" id="btn-next-question">
              ${sess.index + 1 < sess.questions.length ? `Continuar ${ico('arrowRight', 16)}` : `Ver resumen ${ico('check', 16)}`}
            </button>
          </div>
        </div>
      `
          : ''
      }

      ${
        isSim
          ? `
        <div class="sim-footer-bar">
          <div class="sim-footer-inner">
            <button class="btn btn-secondary btn-sm" id="btn-sim-prev" ${sess.index === 0 ? 'disabled' : ''}>${ico('arrowLeft', 15)} Anterior</button>
            <span class="muted" style="font-size:0.82rem; font-weight:700;">${answeredCount}/${sess.questions.length} respondidas</span>
            <div style="display:flex; gap:8px;">
              ${
                sess.index + 1 < sess.questions.length
                  ? `<button class="btn btn-secondary btn-sm" id="btn-sim-next">Siguiente ${ico('arrowRight', 15)}</button>`
                  : ''
              }
              <button class="btn btn-primary btn-sm" id="btn-sim-finish">Entregar examen</button>
            </div>
          </div>
        </div>
      `
          : ''
      }
    `;

    document.getElementById('btn-exit-arena').addEventListener('click', closeArena);

    const zoom1 = document.getElementById('btn-zoom-img');
    const zoom2 = document.getElementById('btn-zoom-img-wrap');
    if (zoom1 && q.imagen) zoom1.addEventListener('click', () => openLightbox(`/${q.imagen}`, q.imagen_alt));
    if (zoom2 && q.imagen) zoom2.addEventListener('click', () => openLightbox(`/${q.imagen}`, q.imagen_alt));

    arena.querySelectorAll('[data-opt]').forEach((btn) => {
      btn.addEventListener('click', () => selectOption(Number(btn.dataset.opt)));
    });

    if (!isSim && sess.revealed) {
      document.getElementById('btn-next-question').addEventListener('click', advanceQuestion);
    }

    if (isSim) {
      arena.querySelectorAll('[data-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sess.index = Number(btn.dataset.jump);
          renderArena();
        });
      });
      const prevBtn = document.getElementById('btn-sim-prev');
      const nextBtn = document.getElementById('btn-sim-next');
      if (prevBtn) prevBtn.addEventListener('click', () => { if (sess.index > 0) { sess.index--; renderArena(); } });
      if (nextBtn) nextBtn.addEventListener('click', () => { if (sess.index + 1 < sess.questions.length) { sess.index++; renderArena(); } });
      document.getElementById('btn-sim-finish').addEventListener('click', () => {
        const unanswered = sess.questions.length - Object.keys(sess.answers).length;
        if (unanswered > 0 && !confirm(`Tienes ${unanswered} preguntas sin responder. ¿Entregar el simulacro ahora?`)) {
          return;
        }
        finishSession();
      });
    }
  }

  async function selectOption(optIdx) {
    const sess = state.session;
    if (!sess || sess.finished) return;
    const q = sess.questions[sess.index];
    if (optIdx < 0 || optIdx >= q.opciones.length) return;
    const isCorrect = optIdx === q.respuesta_correcta;

    if (sess.mode === 'simulacro') {
      sess.answers[sess.index] = {
        questionId: q.id,
        selectedIndex: optIdx,
        isCorrect
      };
      renderArena();
      return;
    }

    if (sess.revealed) return;
    sess.answers[sess.index] = {
      questionId: q.id,
      selectedIndex: optIdx,
      isCorrect
    };
    sess.revealed = true;
    sess.xpEarned += isCorrect ? 10 : 2;
    await consumeFreeQuestion();
    renderArena();

    await OfflineDB.recordLocalProgress(state.activeProfileId, q.id, isCorrect);
    try {
      const res = await apiFetch(`/api/profiles/${state.activeProfileId}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          questionId: q.id,
          selectedIndex: optIdx,
          isCorrect
        })
      });
      if (res.goalJustCompleted) {
        sess.goalJustCompleted = true;
        sess.xpEarned += 35;
        launchConfetti();
        showToast('Meta diaria completada. +35 XP adicionales y racha actualizada.', 'success');
      }
      if (res.profile) {
        if (state.dashboard) state.dashboard.profile = res.profile;
        renderHeader();
      }
    } catch {
      await OfflineDB.enqueueSync({
        type: 'answer',
        profileId: state.activeProfileId,
        payload: {
          questionId: q.id,
          selectedIndex: optIdx,
          isCorrect,
          answeredAt: new Date().toISOString()
        }
      });
      state.pendingSyncCount++;
      updateStatusBanner();
    }
  }

  function advanceQuestion() {
    const sess = state.session;
    if (!sess) return;
    if (sess.index + 1 < sess.questions.length) {
      // Gancho de 5 preguntas gratuitas: al intentar avanzar hacia la pregunta 6, mostrar Paywall (14,99 €)
      if (!isPremiumUser() && getFreeQuestionsUsed() >= FREE_QUESTION_LIMIT) {
        state.pendingPaywallResume = () => {
          if (state.session && !state.session.finished) {
            state.session.index++;
            state.session.revealed = false;
            renderArena();
          }
        };
        openPaywallModal('question6');
        return;
      }
      sess.index++;
      sess.revealed = false;
      renderArena();
    } else {
      finishSession();
    }
  }

  async function finishSession() {
    const sess = state.session;
    if (!sess || sess.finished) return;
    sess.finished = true;
    if (sess.timerId) clearInterval(sess.timerId);

    const durationSeconds = Math.max(1, Math.round((Date.now() - sess.startedAt) / 1000));
    const totalQuestions = sess.questions.length;

    const breakdownMap = new Map();
    let correctAnswers = 0;
    const answersForSim = [];

    sess.questions.forEach((q, idx) => {
      const ans = sess.answers[idx];
      const isCorrect = Boolean(ans && ans.isCorrect);
      if (isCorrect) correctAnswers++;

      if (!breakdownMap.has(q.tarea)) {
        breakdownMap.set(q.tarea, { tarea: q.tarea, total: 0, correct: 0 });
      }
      const b = breakdownMap.get(q.tarea);
      b.total++;
      if (isCorrect) b.correct++;

      if (sess.mode === 'simulacro') {
        answersForSim.push({
          questionId: q.id,
          selectedIndex: ans ? ans.selectedIndex : -1,
          isCorrect
        });
        OfflineDB.recordLocalProgress(state.activeProfileId, q.id, isCorrect);
      }
    });

    const breakdown = [...breakdownMap.values()].sort((a, b) => a.tarea - b.tarea);
    const passed = sess.mode === 'simulacro' ? correctAnswers >= 15 : null;

    sess.summaryData = {
      totalQuestions,
      correctAnswers,
      durationSeconds,
      breakdown,
      passed
    };

    try {
      const res = await apiFetch(`/api/profiles/${state.activeProfileId}/sessions`, {
        method: 'POST',
        body: JSON.stringify({
          mode: sess.mode,
          tareaFilter: sess.tarea,
          totalQuestions,
          correctAnswers,
          durationSeconds,
          breakdown,
          answers: answersForSim
        })
      });
      sess.xpEarned += res.bonusXp || 20;
      if (res.goalJustCompleted) sess.goalJustCompleted = true;
      if (res.profile && state.dashboard) {
        state.dashboard.profile = res.profile;
        renderHeader();
      }
    } catch {
      await OfflineDB.enqueueSync({
        type: 'session',
        profileId: state.activeProfileId,
        payload: {
          mode: sess.mode,
          tareaFilter: sess.tarea,
          totalQuestions,
          correctAnswers,
          passed,
          durationSeconds,
          xpEarned: sess.xpEarned + 20,
          breakdown,
          completedAt: new Date().toISOString()
        }
      });
      for (const a of answersForSim) {
        await OfflineDB.enqueueSync({
          type: 'answer',
          profileId: state.activeProfileId,
          payload: { ...a, answeredAt: new Date().toISOString() }
        });
      }
      state.pendingSyncCount++;
      updateStatusBanner();
    }

    if (passed === true || sess.goalJustCompleted || (sess.mode !== 'simulacro' && correctAnswers / totalQuestions >= 0.7)) {
      launchConfetti();
    }

    renderArena();
  }

  function renderSessionSummary(arena, sess) {
    const { totalQuestions, correctAnswers, durationSeconds, breakdown, passed } = sess.summaryData;
    const pct = totalQuestions > 0 ? Math.round((correctAnswers / totalQuestions) * 100) : 0;
    const isSim = sess.mode === 'simulacro';
    const letters = ['A', 'B', 'C'];

    let title = 'Sesión completada';
    let subtitle = `Has respondido ${correctAnswers} de ${totalQuestions} correctamente en ${formatDuration(durationSeconds)}.`;

    if (isSim) {
      title = passed ? 'Resultado: APTO en el Simulacro CCSE' : 'Resultado: NO APTO';
      subtitle = passed
        ? `Has superado el mínimo oficial de 15/25 aciertos (60%) con ${correctAnswers}/25 (${pct}%) en ${formatDuration(durationSeconds)}.`
        : `Has obtenido ${correctAnswers}/25 (${pct}%). Se requieren al menos 15 aciertos (60%) para aprobar. Los fallos se han añadido a Repaso Inteligente.`;
    }

    arena.innerHTML = `
      <div class="arena-topbar">
        <div class="arena-topbar-inner">
          <strong>Resumen de la sesión</strong>
          <div style="flex:1"></div>
          <button class="btn btn-primary btn-sm" id="btn-finish-close">Volver al panel</button>
        </div>
      </div>

      <div class="arena-body" style="padding-bottom:60px;">
        <div class="card summary-hero">
          ${
            sess.goalJustCompleted
              ? `<span class="badge badge-success" style="margin-bottom:10px;">${ico('flame', 13)} Meta diaria completada · Racha actualizada</span>`
              : ''
          }
          ${
            isSim
              ? `<span class="badge ${passed ? 'badge-success' : 'badge-danger'}" style="margin-bottom:10px;">${passed ? 'APTO (≥ 15/25)' : 'NO APTO (< 15/25)'}</span>`
              : ''
          }
          <h1 class="hero-greeting">${title}</h1>
          <p class="hero-sub">${subtitle}</p>

          <div class="summary-ring-center">
            ${CCSECharts.renderProgressRing(
              pct,
              isSim ? (passed ? '#1E6B52' : '#B42336') : '#1B365D',
              112,
              9,
              `${correctAnswers}/${totalQuestions}`
            )}
          </div>

          <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-bottom:18px;">
            <span class="badge badge-cobalt">${ico('bolt', 13)} +${sess.xpEarned} XP</span>
            <span class="badge badge-neutral">${ico('clock', 13)} ${formatDuration(durationSeconds)}</span>
            <span class="badge badge-success">${ico('target', 13)} ${pct}% precisión</span>
          </div>

          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <button class="btn btn-primary" id="btn-summary-home">Volver a la Ruta</button>
            <button class="btn btn-secondary" id="btn-summary-repeat">
              ${ico('refresh', 16)} ${isSim ? 'Repetir simulacro' : 'Nueva lección rápida'}
            </button>
            ${
              isSim
                ? `<button class="btn btn-success" id="btn-summary-diploma">${ico('share', 16)} Compartir / Descargar Diploma</button>`
                : ''
            }
          </div>
        </div>

        <div class="card section-gap">
          <h2 class="section-title" style="margin-bottom:14px;">${ico('chart', 18)} Desglose por tarea oficial</h2>
          ${CCSECharts.renderSimulacroBreakdownChart(breakdown, state.config?.tareas || state.dashboard?.tareas)}
        </div>

        <div class="card section-gap">
          <h2 class="section-title" style="margin-bottom:14px;">${ico('clipboard', 18)} Revisión detallada de preguntas</h2>
          ${sess.questions
            .map((q, idx) => {
              const ans = sess.answers[idx];
              const ok = Boolean(ans && ans.isCorrect);
              const selectedTxt =
                ans && ans.selectedIndex >= 0
                  ? `${letters[ans.selectedIndex]}) ${q.opciones[ans.selectedIndex]}`
                  : 'Sin responder';
              return `
                <div class="review-item ${ok ? 'ok' : 'fail'}">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
                    <span class="badge ${ok ? 'badge-success' : 'badge-danger'}">${ok ? 'Correcta' : 'Incorrecta'} · T${q.tarea} (#${q.id})</span>
                    ${
                      q.imagen
                        ? `<button class="btn btn-ghost btn-sm btn-review-img" data-src="/${escapeHtml(q.imagen)}" data-alt="${escapeHtml(q.imagen_alt || '')}" style="padding:3px 9px; min-height:28px;">${ico('image', 14)} Ver gráfico</button>`
                        : ''
                    }
                  </div>
                  <p style="margin:0 0 6px; font-weight:700;">${idx + 1}. ${escapeHtml(q.pregunta)}</p>
                  ${!ok ? `<p style="margin:0 0 4px; font-size:0.84rem; color:var(--danger-dark);">Tu respuesta: ${escapeHtml(selectedTxt)}</p>` : ''}
                  <p style="margin:0 0 4px; font-size:0.84rem; color:var(--success-dark); font-weight:700;">
                    Correcta: ${letters[q.respuesta_correcta]}) ${escapeHtml(q.opciones[q.respuesta_correcta])}
                  </p>
                  ${q.explicacion_corta ? `<p class="muted" style="margin:0; font-size:0.82rem;">${ico('info', 13)} ${escapeHtml(q.explicacion_corta)}</p>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    document.getElementById('btn-finish-close').addEventListener('click', closeArena);
    document.getElementById('btn-summary-home').addEventListener('click', closeArena);
    document.getElementById('btn-summary-repeat').addEventListener('click', () => {
      startSession(isSim ? 'simulacro' : 'quick');
    });
    const diplomaBtn = document.getElementById('btn-summary-diploma');
    if (diplomaBtn && window.CCSEExtras) {
      diplomaBtn.addEventListener('click', async () => {
        const result = await CCSEExtras.shareOrDownloadDiploma({
          profileName: state.dashboard?.profile?.name || 'Estudiante CCSE',
          correctAnswers,
          totalQuestions,
          passed,
          durationSeconds,
          breakdown
        });
        showToast(result === 'shared' ? 'Diploma compartido.' : 'Informe PNG descargado.', 'success');
      });
    }
    arena.querySelectorAll('.btn-review-img').forEach((btn) => {
      btn.addEventListener('click', () => openLightbox(btn.dataset.src, btn.dataset.alt));
    });
  }

  // ================= GLOBAL EVENTS & KEYBOARD SHORTCUTS =================
  function bindGlobalEvents() {
    document.getElementById('brand-home-btn').addEventListener('click', () => switchView('home'));
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.nav));
    });

    document.getElementById('hdr-profile-btn').addEventListener('click', () => openProfileModal(false));
    document.getElementById('profile-modal').addEventListener('click', (e) => {
      if (e.target.id === 'profile-modal') closeProfileModal();
    });
    document.getElementById('auth-modal').addEventListener('click', (e) => {
      if (e.target.id === 'auth-modal') closeAuthModal();
    });
    document.getElementById('paywall-modal').addEventListener('click', (e) => {
      if (e.target.id === 'paywall-modal') closePaywallModal();
    });
    document.getElementById('legal-modal').addEventListener('click', (e) => {
      if (e.target.id === 'legal-modal') closeLegalModal();
    });
    document.querySelectorAll('[data-legal]').forEach((btn) => {
      btn.addEventListener('click', () => openLegalModal(btn.dataset.legal));
    });

    document.getElementById('lightbox-close-btn').addEventListener('click', closeLightbox);
    document.getElementById('lightbox-zoom-btn').addEventListener('click', () => {
      state.lightboxZoomLevel = (state.lightboxZoomLevel + 1) % 3;
      applyLightboxZoom();
    });
    document.getElementById('lightbox-modal').addEventListener('click', (e) => {
      if (e.target.id === 'lightbox-modal') closeLightbox();
    });

    window.addEventListener('online', () => {
      state.online = true;
      updateStatusBanner();
      flushPendingSync();
      refreshOfflineCache(true);
    });

    window.addEventListener('offline', () => {
      state.online = false;
      updateStatusBanner();
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      if (state.currentView === 'home' || state.currentView === 'settings') renderCurrentView();
    });

    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (!document.getElementById('lightbox-modal').classList.contains('hidden')) {
          closeLightbox();
          return;
        }
        if (!document.getElementById('legal-modal').classList.contains('hidden')) {
          closeLegalModal();
          return;
        }
        if (!document.getElementById('paywall-modal').classList.contains('hidden')) {
          closePaywallModal();
          return;
        }
        if (!document.getElementById('auth-modal').classList.contains('hidden')) {
          closeAuthModal();
          return;
        }
        if (!document.getElementById('profile-modal').classList.contains('hidden')) {
          closeProfileModal();
          return;
        }
        return;
      }

      if (!state.session || state.session.finished) return;

      const key = e.key.toLowerCase();
      if (key === '1' || key === 'a') {
        e.preventDefault();
        selectOption(0);
      } else if (key === '2' || key === 'b') {
        e.preventDefault();
        selectOption(1);
      } else if (key === '3' || key === 'c') {
        e.preventDefault();
        selectOption(2);
      } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
        if (state.session.mode === 'simulacro') {
          if (state.session.index + 1 < state.session.questions.length) {
            e.preventDefault();
            state.session.index++;
            renderArena();
          }
        } else if (state.session.revealed) {
          e.preventDefault();
          advanceQuestion();
        }
      } else if (e.key === 'ArrowLeft' && state.session.mode === 'simulacro') {
        if (state.session.index > 0) {
          e.preventDefault();
          state.session.index--;
          renderArena();
        }
      }
    });
  }

  // ================= INIT =================
  document.addEventListener('DOMContentLoaded', async () => {
    try {
      bindGlobalEvents();
      registerServiceWorker();
      await loadInitialData();

      const params = new URLSearchParams(window.location.search);
      const checkoutState = params.get('checkout');
      if (checkoutState === 'success') {
        window.history.replaceState({}, '', '/app');
        await loadSavedUser();
        renderCurrentView();
        showToast('Pago completado. Verificando activación del Pack Completo...', 'success');
      } else if (checkoutState === 'cancel') {
        window.history.replaceState({}, '', '/app');
        showToast('Pago cancelado. Puedes desbloquear el Pack Completo cuando quieras.', 'info');
      }

      const resetEmail = params.get('resetEmail');
      const resetCode = params.get('resetCode');
      if (resetEmail && resetCode) {
        window.history.replaceState({}, '', '/app');
        openAuthModal('reset', null, { email: resetEmail, code: resetCode });
      }

      const launch = params.get('launch');
      if (launch === 'quick' || launch === 'simulacro' || launch === 'review') {
        window.history.replaceState({}, '', '/app');
        startSession(launch);
      }
    } catch (err) {
      console.error('Error iniciando CCSE Studio:', err);
      renderBootFallbackCard(err?.message || 'Error inesperado al iniciar');
    }
  });
})();
