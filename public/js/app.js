/**
 * CCSE Studio — Frontend PWA Principal (Offline-First + Duolingo Mechanics + Web Push)
 */
(function () {
  'use strict';

  const AVATARS = ['🌟', '🧭', '🦉', '📚', '☀️', '🏛️', '🌿', '🚀'];
  const COLORS = ['#D95D39', '#2B5B84', '#2D8A68', '#8E4B9E', '#C98A1A', '#0F766E'];
  const PUSH_TIME_PRESETS = ['17:00', '17:15', '17:30', '17:45', '18:00'];

  const state = {
    online: navigator.onLine,
    config: null,
    profiles: [],
    activeProfileId: null,
    dashboard: null,
    currentView: 'home',
    cachedQuestionCount: 0,
    cachedImageCount: 0,
    pendingSyncCount: 0,
    deferredInstallPrompt: null,
    swRegistration: null,
    session: null // Active study/simulacro session
  };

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
      el.style.transition = 'opacity 0.25s, transform 0.25s';
      setTimeout(() => el.remove(), 260);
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
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Error HTTP ${res.status}`);
    }
    return data;
  }

  // ================= CONFETTI CELEBRATION =================
  function launchConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    canvas.classList.remove('hidden');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    const palette = ['#D95D39', '#2D8A68', '#D99B26', '#2B5B84', '#8E4B9E', '#F59E0B'];

    const pieces = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      w: 7 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      color: palette[Math.floor(Math.random() * palette.length)],
      vx: (Math.random() - 0.5) * 4,
      vy: 2.5 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.2
    }));

    let frames = 0;
    function tick() {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (frames < 135) {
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
      banner.textContent = customMsg;
      banner.className = `status-banner ${isSyncing ? 'syncing' : ''}`;
      return;
    }
    if (!state.online) {
      banner.textContent = `📶 Estás estudiando en modo offline (${state.cachedQuestionCount} preguntas y gráficos en caché). Tu progreso se sincronizará al volver a conectar.`;
      banner.className = 'status-banner';
    } else if (state.pendingSyncCount > 0) {
      banner.textContent = `🔄 Sincronizando ${state.pendingSyncCount} eventos guardados offline...`;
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
        // Pedir al Service Worker que precachee todas las imágenes nuevas en public/images/ccse/
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'CACHE_IMAGES' });
        }
      }
      if (!silent) {
        showToast(`Caché offline actualizada: ${state.cachedQuestionCount} preguntas y ${state.cachedImageCount} gráficos.`, 'success');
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

    updateStatusBanner(`🔄 Sincronizando ${pending.length} registros offline...`, true);

    // Agrupar por perfil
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
      showToast('Progreso offline sincronizado con SQLite.', 'success');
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

  async function loadInitialData() {
    const savedProfileId = Number(localStorage.getItem('ccse_active_profile_id') || 0);

    try {
      const [cfg, profRes] = await Promise.all([
        apiFetch('/api/config'),
        apiFetch('/api/profiles')
      ]);
      state.config = cfg;
      state.profiles = profRes.profiles || [];
      await OfflineDB.setKV('config', cfg);
      await OfflineDB.setKV('profiles', state.profiles);
      state.online = true;
    } catch {
      // Fallback 100% offline desde IndexedDB
      state.online = false;
      state.config = await OfflineDB.getKV('config');
      state.profiles = (await OfflineDB.getKV('profiles')) || [];
    }

    if (state.profiles.length > 0) {
      const found = state.profiles.find((p) => p.id === savedProfileId);
      state.activeProfileId = found ? found.id : state.profiles[0].id;
      localStorage.setItem('ccse_active_profile_id', String(state.activeProfileId));
    }

    const cachedQs = await OfflineDB.getAllQuestions();
    state.cachedQuestionCount = cachedQs.length;
    const pending = await OfflineDB.getPendingSyncItems();
    state.pendingSyncCount = pending.length;

    await loadDashboard();
    updateStatusBanner();

    if (navigator.onLine) {
      flushPendingSync();
      refreshOfflineCache(true);
    }
  }

  async function loadDashboard() {
    if (!state.activeProfileId) return;
    try {
      const dash = await apiFetch(`/api/profiles/${state.activeProfileId}/dashboard`);
      state.dashboard = dash;
      await OfflineDB.setKV(`dashboard_${state.activeProfileId}`, dash);
      // Actualizar también en la lista local de perfiles
      const idx = state.profiles.findIndex((p) => p.id === dash.profile.id);
      if (idx >= 0) state.profiles[idx] = dash.profile;
      else state.profiles.push(dash.profile);
      await OfflineDB.setKV('profiles', state.profiles);
    } catch {
      const cached = await OfflineDB.getKV(`dashboard_${state.activeProfileId}`);
      if (cached) state.dashboard = cached;
    }

    renderHeader();
    renderCurrentView();
  }

  // ================= HEADER & NAVIGATION =================
  function renderHeader() {
    const profile = state.dashboard?.profile || state.profiles.find((p) => p.id === state.activeProfileId);
    if (!profile) return;

    document.getElementById('hdr-streak').textContent = `🔥 ${profile.streak_current}`;
    document.getElementById('hdr-xp').textContent = `⚡ ${profile.xp} XP`;
    const avatarEl = document.getElementById('hdr-avatar');
    avatarEl.textContent = profile.avatar || '🌟';
    avatarEl.style.background = profile.color || '#D95D39';
    document.getElementById('hdr-name').textContent = profile.name;
  }

  function switchView(viewName) {
    state.currentView = viewName;
    ['home', 'simulacro', 'stats', 'settings'].forEach((v) => {
      document.getElementById(`view-${v}`).classList.toggle('hidden', v !== viewName);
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
    else if (state.currentView === 'stats') renderStatsView();
    else if (state.currentView === 'settings') renderSettingsView();
  }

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
    if (isStandalonePwa() || localStorage.getItem('ccse_install_dismissed') === '1') {
      return '';
    }
    if (state.deferredInstallPrompt) {
      return `
        <div class="install-banner" id="home-install-banner">
          <div class="install-banner-text">
            <strong>📲 Instala CCSE Studio en tu móvil</strong>
            <span>Ábrela a pantalla completa, estudia sin internet y recibe recordatorios diarios.</span>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            <button class="btn btn-primary btn-sm" id="btn-banner-install">Instalar app</button>
            <button class="btn btn-ghost btn-sm" id="btn-banner-dismiss" aria-label="Ocultar aviso">✕</button>
          </div>
        </div>
      `;
    }
    if (isIosDevice()) {
      return `
        <div class="install-banner" id="home-install-banner">
          <div class="install-banner-text">
            <strong>📲 Instala CCSE Studio en tu iPhone / iPad</strong>
            <span>En Safari pulsa <strong>Compartir (⬆️)</strong> y elige <strong>«Añadir a pantalla de inicio»</strong> para usarla como app y activar notificaciones.</span>
          </div>
          <button class="btn btn-ghost btn-sm" id="btn-banner-dismiss" aria-label="Ocultar aviso">✕</button>
        </div>
      `;
    }
    return '';
  }

  // ================= VIEW 1: HOME & SKILL TREE =================
  function renderHomeView() {
    const container = document.getElementById('view-home');
    const { profile, tareas, weakestTarea, summary } = state.dashboard;
    const today = profile.today || { questions_answered: 0, progress_pct: 0, goal_completed: false };
    const remaining = Math.max(0, profile.daily_goal_questions - today.questions_answered);

    const greetingMsg = today.goal_completed
      ? `¡Meta diaria cumplida, ${escapeHtml(profile.name)}! 🎉`
      : `¡Hola, ${escapeHtml(profile.name)}! Listo para avanzar`;

    const subMsg = today.goal_completed
      ? `Racha asegurada (${profile.streak_current} ${profile.streak_current === 1 ? 'día' : 'días'}). Puedes seguir sumando XP o hacer un simulacro.`
      : `Te faltan ${remaining} ${remaining === 1 ? 'pregunta' : 'preguntas'} para completar tu meta de hoy y mantener tu racha.`;

    container.innerHTML = `
      ${renderInstallBannerHtml()}
      <div class="card hero-card">
        <div class="hero-top">
          <div>
            <h1 class="hero-greeting">${greetingMsg}</h1>
            <p class="hero-sub">${subMsg}</p>
          </div>
          ${CCSECharts.renderProgressRing(
            today.progress_pct,
            today.goal_completed ? '#2D8A68' : '#D95D39',
            78,
            7,
            `${today.questions_answered}/${profile.daily_goal_questions}`
          )}
        </div>

        <div class="daily-bar-wrap">
          <div class="daily-bar-labels">
            <span>Meta diaria (${profile.daily_goal_questions} preguntas)</span>
            <span>${today.progress_pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${today.goal_completed ? 'done' : ''}" style="width:${today.progress_pct}%"></div>
          </div>
        </div>

        <div class="hero-actions">
          <button class="btn btn-primary btn-lg" id="btn-launch-quick">
            ⚡ Lección de 3 minutos (10 preguntas)
          </button>
          <button class="btn btn-secondary btn-lg" id="btn-launch-sim-home">
            ⏱️ Simulacro Real (25 preg.)
          </button>
        </div>
      </div>

      <div class="quick-cards-row">
        <button class="action-tile" id="btn-launch-review">
          <span class="tile-icon" style="background:var(--danger-soft); color:var(--danger);">🧠</span>
          <div class="tile-body">
            <h2 class="tile-title">Repaso Inteligente</h2>
            <p class="tile-desc">
              ${
                profile.review_due_count > 0
                  ? `Refuerza ${profile.review_due_count} ${profile.review_due_count === 1 ? 'pregunta fallada o pendiente' : 'preguntas falladas o pendientes'}.`
                  : '¡Sin fallos pendientes! Todo consolidado por ahora.'
              }
            </p>
          </div>
          <span class="badge ${profile.review_due_count > 0 ? 'badge-danger' : 'badge-success'}">
            ${profile.review_due_count > 0 ? `${profile.review_due_count} pendientes` : 'Al día ✓'}
          </span>
        </button>

        ${
          weakestTarea
            ? `
          <button class="action-tile" id="btn-practice-weak" data-tarea="${weakestTarea.id}">
            <span class="tile-icon" style="background:${weakestTarea.colorSoft}; color:${weakestTarea.color};">🎯</span>
            <div class="tile-body">
              <h2 class="tile-title">Área a reforzar: ${weakestTarea.codigo}</h2>
              <p class="tile-desc">${escapeHtml(weakestTarea.nombreCorto)} · ${weakestTarea.mastery_pct}% de dominio</p>
            </div>
            <span class="badge badge-primary">Practicar →</span>
          </button>
        `
            : ''
        }
      </div>

      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">🗺️ Ruta de aprendizaje CCSE</h2>
            <p class="muted" style="margin:2px 0 0; font-size:0.86rem;">
              Las 5 tareas oficiales del Instituto Cervantes · ${summary.mastered_questions}/${summary.total_questions} preguntas dominadas (${summary.overall_mastery_pct}%)
            </p>
          </div>
          <span class="badge badge-amber">Banco: ${summary.total_questions} preg.</span>
        </div>

        <div class="skill-tree">
          ${tareas
            .map((t) => {
              const isWeak = weakestTarea && weakestTarea.id === t.id && t.mastery_pct < 80;
              const stars = '★'.repeat(t.level) + '☆'.repeat(5 - t.level);
              return `
                <div class="skill-node ${isWeak ? 'is-weak' : ''}">
                  <div class="skill-ring-wrap">
                    ${CCSECharts.renderProgressRing(t.mastery_pct, t.color, 72, 7)}
                  </div>
                  <div class="skill-info">
                    <div class="skill-meta-row">
                      <span class="badge" style="background:${t.colorSoft}; color:${t.color};">${t.codigo} · Nivel ${t.level}/5</span>
                      ${isWeak ? '<span class="badge badge-primary">Prioridad recomendada</span>' : ''}
                      ${t.failed_questions > 0 ? `<span class="badge badge-danger">${t.failed_questions} a repasar</span>` : ''}
                    </div>
                    <h3 class="skill-title">${escapeHtml(t.nombre)}</h3>
                    <p class="skill-desc">${escapeHtml(t.descripcion)}</p>
                    <div class="skill-footer">
                      <div>
                        <span class="stars-row" aria-label="Nivel ${t.level} de 5">${stars}</span>
                        <span class="muted" style="font-size:0.8rem; margin-left:8px;">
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
        localStorage.setItem('ccse_install_dismissed', '1');
        renderHomeView();
      });
    }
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
        <span class="badge badge-cobalt" style="margin-bottom:10px;">Formato oficial Instituto Cervantes</span>
        <h1 class="hero-greeting">Simulacro Real CCSE</h1>
        <p class="hero-sub">
          Pon a prueba tus conocimientos en condiciones reales de examen: 25 preguntas aleatorias ponderadas entre las 5 tareas oficiales y un límite de 45 minutos.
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
            <div class="kpi-label">Banco disponible</div>
            <div class="kpi-value">${summary.total_questions}</div>
          </div>
        </div>

        <button class="btn btn-primary btn-lg" id="btn-start-simulacro">
          ⏱️ Comenzar Simulacro Oficial ahora
        </button>
      </div>

      <div class="card section-gap">
        <div class="section-header">
          <h2 class="section-title">📋 Historial de simulacros</h2>
          <span class="muted" style="font-size:0.84rem;">${recentSimulacros.length} realizados</span>
        </div>

        ${
          recentSimulacros.length === 0
            ? `<p class="muted">Todavía no has completado ningún simulacro con este perfil. ¡Haz el primero para ver tu diagnóstico por tarea!</p>`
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
                        <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
                          <span class="badge ${s.passed ? 'badge-success' : 'badge-danger'}">${s.passed ? 'APTO ✓' : 'NO APTO'}</span>
                          <strong>${s.correct_answers}/${s.total_questions} aciertos (${pct}%)</strong>
                        </div>
                        <span class="muted" style="font-size:0.82rem;">${dateLabel} · Duración: ${formatDuration(s.duration_seconds || 0)}</span>
                      </div>
                      <span class="badge badge-cobalt">+${s.xp_earned} XP</span>
                    </div>
                  `;
                })
                .join('')
        }
      </div>
    `;

    document.getElementById('btn-start-simulacro').addEventListener('click', () => startSession('simulacro'));
  }

  // ================= VIEW 3: PROGRESO / STATS =================
  function renderStatsView() {
    const container = document.getElementById('view-stats');
    const { profile, summary, tareas, last7Days, weakestTarea } = state.dashboard;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Dominio del temario</div>
          <div class="kpi-value" style="color:var(--success);">${summary.overall_mastery_pct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Precisión media</div>
          <div class="kpi-value" style="color:var(--cobalt);">${summary.global_accuracy_pct}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Racha actual / récord</div>
          <div class="kpi-value" style="color:var(--amber);">🔥 ${profile.streak_current} <span class="muted" style="font-size:0.9rem;">/ ${profile.streak_best}</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Experiencia total</div>
          <div class="kpi-value" style="color:var(--primary);">⚡ ${profile.xp}</div>
        </div>
      </div>

      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">📊 Dominio por cada una de las 5 tareas</h2>
            <p class="muted" style="margin:2px 0 0; font-size:0.84rem;">Porcentaje de preguntas dominadas y precisión histórica</p>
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
            <h2 class="section-title">📈 Evolución de los últimos 7 días</h2>
            <p class="muted" style="margin:2px 0 0; font-size:0.84rem;">Preguntas respondidas cada día frente a tu meta (${profile.daily_goal_questions}/día)</p>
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

    container.innerHTML = `
      <!-- Daily Goal -->
      <div class="card">
        <div class="section-header">
          <div>
            <h2 class="section-title">🎯 Meta diaria de estudio</h2>
            <p class="muted" style="margin:2px 0 0; font-size:0.84rem;">Elige un ritmo sostenible para mantener tu racha sin estrés</p>
          </div>
        </div>
        <div class="goal-grid">
          ${goals
            .map((g) => {
              const active = profile.daily_goal_questions === g.questions;
              return `
                <button class="goal-option ${active ? 'active' : ''}" data-goal="${g.questions}">
                  <div>
                    <div style="font-weight:900;">${g.label}</div>
                    <div class="muted" style="font-size:0.82rem;">${g.description}</div>
                  </div>
                  <span>${active ? '✓' : ''}</span>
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
            <h2 class="section-title">🔔 Recordatorio diario inteligente (17:00 – 18:00)</h2>
            <p class="muted" style="margin:2px 0 0; font-size:0.84rem;">
              Política anti-spam: solo te enviaremos el aviso si aún no has completado tu meta diaria de hoy.
            </p>
          </div>
          <span class="badge ${profile.push_subscribed && profile.notification_enabled ? 'badge-success' : 'badge-amber'}">
            ${profile.push_subscribed && profile.notification_enabled ? 'Activas ✓' : 'Inactivas'}
          </span>
        </div>

        <label style="font-weight:800; font-size:0.88rem; display:block;">Hora preferida del recordatorio:</label>
        <div class="time-chips">
          ${PUSH_TIME_PRESETS.map(
            (t) => `
              <button class="time-chip ${profile.notification_time === t ? 'active' : ''}" data-push-time="${t}">
                ${t}${t === '17:30' ? ' ★' : ''}
              </button>
            `
          ).join('')}
        </div>

        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:16px;">
          <label for="custom-push-time" class="muted" style="font-size:0.84rem; font-weight:700;">Otra hora personalizada:</label>
          <input type="time" id="custom-push-time" class="form-input" style="width:auto;" value="${escapeHtml(profile.notification_time || '17:30')}" />
          <button class="btn btn-secondary btn-sm" id="btn-save-custom-time">Guardar hora</button>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:10px;">
          <button class="btn btn-primary" id="btn-enable-push" ${!pushSupported ? 'disabled' : ''}>
            🔔 ${profile.push_subscribed ? 'Reactivar / Sincronizar dispositivo' : 'Activar notificaciones push'}
          </button>
          <button class="btn btn-secondary" id="btn-test-push">
            🧪 Enviar notificación de prueba
          </button>
          ${
            profile.push_subscribed
              ? `<button class="btn btn-ghost btn-sm" id="btn-disable-push">Desactivar recordatorios</button>`
              : ''
          }
        </div>
        ${
          !pushSupported
            ? `<p class="muted" style="font-size:0.82rem; margin-top:10px;">Este navegador no soporta Web Push API. Usa Chrome, Edge o Firefox en localhost/HTTPS.</p>`
            : pushPerm === 'denied'
            ? `<p style="color:var(--danger); font-size:0.84rem; margin-top:10px; font-weight:700;">Has bloqueado los permisos de notificación en el navegador. Habilítalos desde el icono del candado junto a la URL.</p>`
            : ''
        }
      </div>

      <!-- Local Profiles -->
      <div class="card section-gap">
        <div class="section-header">
          <div>
            <h2 class="section-title">👥 Perfiles locales en este dispositivo</h2>
            <p class="muted" style="margin:2px 0 0; font-size:0.84rem;">Ideal para estudiar en pareja o familia con rachas, XP y fallos independientes</p>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-open-new-profile">+ Nuevo perfil</button>
        </div>

        <div class="profile-list">
          ${state.profiles
            .map(
              (p) => `
              <div class="profile-row ${p.id === state.activeProfileId ? 'active' : ''}">
                <div style="display:flex; align-items:center; gap:12px;">
                  <span class="profile-avatar" style="width:40px; height:40px; font-size:1.25rem; background:${p.color}">${p.avatar}</span>
                  <div>
                    <strong>${escapeHtml(p.name)}</strong> ${p.id === state.activeProfileId ? '<span class="badge badge-primary">Activo</span>' : ''}
                    <div class="muted" style="font-size:0.8rem;">
                      🔥 ${p.streak_current} días · ⚡ ${p.xp} XP · Meta ${p.daily_goal_questions}/día
                    </div>
                  </div>
                </div>
                <div style="display:flex; gap:6px;">
                  ${
                    p.id !== state.activeProfileId
                      ? `<button class="btn btn-secondary btn-sm btn-switch-profile" data-pid="${p.id}">Usar</button>`
                      : ''
                  }
                  ${
                    state.profiles.length > 1
                      ? `<button class="btn btn-danger-outline btn-sm btn-delete-profile" data-pid="${p.id}" title="Eliminar perfil">🗑️</button>`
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
            <h2 class="section-title">📶 Modo Offline e Instalación PWA</h2>
            <p class="muted" style="margin:2px 0 0; font-size:0.84rem;">
              Preguntas en IndexedDB: <strong>${state.cachedQuestionCount}</strong> · Gráficos locales en caché: <strong>${state.cachedImageCount}</strong> · Cola pendiente: <strong>${state.pendingSyncCount}</strong>
            </p>
          </div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:10px;">
          <button class="btn btn-secondary" id="btn-refresh-offline">🔄 Actualizar caché offline ahora</button>
          ${
            state.deferredInstallPrompt
              ? `<button class="btn btn-success" id="btn-install-pwa">📲 Instalar CCSE Studio como app</button>`
              : ''
          }
        </div>
      </div>
    `;

    // Bind Daily Goal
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

    // Bind Push Time Presets
    container.querySelectorAll('[data-push-time]').forEach((btn) => {
      btn.addEventListener('click', () => updateNotificationTime(btn.dataset.pushTime));
    });
    document.getElementById('btn-save-custom-time').addEventListener('click', () => {
      const val = document.getElementById('custom-push-time').value;
      if (val) updateNotificationTime(val);
    });

    // Bind Push Subscribe / Test / Disable
    document.getElementById('btn-enable-push').addEventListener('click', subscribeToPush);
    document.getElementById('btn-test-push').addEventListener('click', sendTestPush);
    const disableBtn = document.getElementById('btn-disable-push');
    if (disableBtn) disableBtn.addEventListener('click', unsubscribeFromPush);

    // Bind Profiles
    document.getElementById('btn-open-new-profile').addEventListener('click', () => openProfileModal(true));
    container.querySelectorAll('.btn-switch-profile').forEach((btn) => {
      btn.addEventListener('click', () => switchProfile(Number(btn.dataset.pid)));
    });
    container.querySelectorAll('.btn-delete-profile').forEach((btn) => {
      btn.addEventListener('click', () => deleteProfile(Number(btn.dataset.pid)));
    });

    // Bind Offline & PWA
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
      showToast(`Recordatorio programado para las ${timeStr}.`, 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function subscribeToPush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('Tu navegador no soporta notificaciones Web Push.', 'error');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        showToast('Debes permitir notificaciones en el navegador para activar el recordatorio.', 'error');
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

      showToast('¡Notificaciones push activadas con éxito!', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(`No se pudo suscribir a push: ${err.message}`, 'error');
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
      showToast('Recordatorios desactivados para este dispositivo.', 'info');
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
        showToast('¡Notificación de prueba enviada! Comprueba las alertas de tu sistema.', 'success');
      } else {
        showToast('No se pudo entregar la notificación push. Revisa los permisos del navegador.', 'error');
      }
    } catch (err) {
      // Fallback amigable si el usuario aún no activó push pero sí quiere ver el permiso
      showToast(err.message, 'error');
    }
  }

  // ================= PROFILE MODAL & ACTIONS =================
  async function switchProfile(profileId) {
    state.activeProfileId = profileId;
    localStorage.setItem('ccse_active_profile_id', String(profileId));
    closeProfileModal();
    await loadDashboard();
    showToast(`Perfil cambiado a ${state.dashboard?.profile?.name || ''}.`, 'success');
  }

  async function deleteProfile(profileId) {
    if (!confirm('¿Seguro que deseas eliminar este perfil y todo su historial local?')) return;
    try {
      await apiFetch(`/api/profiles/${profileId}`, { method: 'DELETE' });
      state.profiles = state.profiles.filter((p) => p.id !== profileId);
      if (state.activeProfileId === profileId && state.profiles.length > 0) {
        state.activeProfileId = state.profiles[0].id;
        localStorage.setItem('ccse_active_profile_id', String(state.activeProfileId));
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
            <h2 class="section-title" id="profile-modal-title">👥 Cambiar perfil local</h2>
            <button class="btn btn-ghost btn-sm" id="close-profile-modal">✕</button>
          </div>
          <div class="profile-list" style="margin-bottom:16px;">
            ${state.profiles
              .map(
                (p) => `
                <button class="profile-row ${p.id === state.activeProfileId ? 'active' : ''}" data-select-pid="${p.id}" style="width:100%; text-align:left;">
                  <div style="display:flex; align-items:center; gap:12px;">
                    <span class="profile-avatar" style="width:40px; height:40px; font-size:1.25rem; background:${p.color}">${p.avatar}</span>
                    <div>
                      <strong>${escapeHtml(p.name)}</strong>
                      <div class="muted" style="font-size:0.8rem;">🔥 ${p.streak_current} días · ⚡ ${p.xp} XP</div>
                    </div>
                  </div>
                  <span>${p.id === state.activeProfileId ? '✓ Activo' : 'Entrar →'}</span>
                </button>
              `
              )
              .join('')}
          </div>
          <button class="btn btn-primary btn-lg" id="btn-modal-go-create">+ Crear nuevo perfil</button>
        `;

        document.getElementById('close-profile-modal').addEventListener('click', closeProfileModal);
        document.getElementById('btn-modal-go-create').addEventListener('click', () => renderModal(true));
        content.querySelectorAll('[data-select-pid]').forEach((btn) => {
          btn.addEventListener('click', () => switchProfile(Number(btn.dataset.selectPid)));
        });
      } else {
        content.innerHTML = `
          <div class="section-header">
            <h2 class="section-title" id="profile-modal-title">✨ Nuevo perfil local</h2>
            <button class="btn btn-ghost btn-sm" id="close-profile-modal">✕</button>
          </div>
          <form id="create-profile-form">
            <div class="form-row">
              <label for="new-profile-name" style="font-weight:800; font-size:0.88rem;">Nombre</label>
              <input id="new-profile-name" class="form-input" type="text" placeholder="Ej. Laura, Carlos..." maxlength="32" required />
            </div>
            <div class="form-row">
              <label style="font-weight:800; font-size:0.88rem;">Avatar</label>
              <div class="avatar-picker">
                ${AVATARS.map(
                  (a) => `<button type="button" class="avatar-choice ${a === selectedAvatar ? 'active' : ''}" data-av="${a}">${a}</button>`
                ).join('')}
              </div>
            </div>
            <div class="form-row">
              <label style="font-weight:800; font-size:0.88rem;">Color</label>
              <div class="avatar-picker">
                ${COLORS.map(
                  (c) => `<button type="button" class="avatar-choice ${c === selectedColor ? 'active' : ''}" data-col="${c}" style="background:${c}; color:#fff;">${c === selectedColor ? '✓' : ''}</button>`
                ).join('')}
              </div>
            </div>
            <div class="form-row">
              <label for="new-profile-goal" style="font-weight:800; font-size:0.88rem;">Meta diaria</label>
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
              x.textContent = active ? '✓' : '';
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
                daily_goal_questions: dailyGoal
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

  // ================= IMAGE LIGHTBOX =================
  function openLightbox(src, alt) {
    const modal = document.getElementById('lightbox-modal');
    const img = document.getElementById('lightbox-img');
    const caption = document.getElementById('lightbox-caption');
    img.src = src;
    img.alt = alt || 'Recurso visual educativo original';
    caption.textContent = alt || '';
    modal.classList.remove('hidden');
  }

  function closeLightbox() {
    document.getElementById('lightbox-modal').classList.add('hidden');
  }

  // ================= STUDY & SIMULACRO ENGINE =================
  async function startSession(mode, tarea = null) {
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
      // Generación 100% offline desde IndexedDB
      questions = await OfflineDB.buildOfflineSession(mode, state.activeProfileId, tarea, count);
    }

    if (questions.length === 0) {
      if (mode === 'review') {
        showToast('¡No tienes preguntas pendientes de repaso! Prueba una Lección de 3 minutos.', 'success');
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
      answers: {}, // index -> { questionId, selectedIndex, isCorrect }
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
          timerEl.textContent = `⏱️ ${formatDuration(Math.max(0, state.session.remainingSeconds))}`;
          timerEl.classList.toggle('warning', state.session.remainingSeconds <= 300);
        }
        if (state.session.remainingSeconds <= 0) {
          clearInterval(state.session.timerId);
          showToast('¡Tiempo finalizado! Calculando resultados del simulacro...', 'info');
          finishSession();
        }
      }, 1000);
    }

    document.getElementById('study-arena').classList.remove('hidden');
    renderArena();
  }

  function closeArena() {
    if (state.session && !state.session.finished && Object.keys(state.session.answers).length > 0) {
      if (!confirm('¿Salir de la sesión actual? El progreso ya respondido en práctica se mantiene guardado.')) {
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
    return list.find((t) => t.id === tareaId) || { codigo: `T${tareaId}`, nombreCorto: `Tarea ${tareaId}`, color: '#D95D39', colorSoft: '#FDECE6' };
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
            <span>🖼️ Recurso visual educativo original</span>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-zoom-img" style="padding:2px 8px; min-height:28px;">🔍 Ampliar</button>
          </div>
          <button type="button" class="visual-resource-btn" id="btn-zoom-img-wrap" aria-label="Ampliar recurso visual educativo">
            <img class="visual-resource-img" src="/${escapeHtml(q.imagen)}" alt="${escapeHtml(q.imagen_alt || 'Recurso visual educativo original')}" loading="eager" />
          </button>
        </div>
      `
      : '';

    const letters = ['A', 'B', 'C'];

    arena.innerHTML = `
      <div class="arena-topbar">
        <div class="arena-topbar-inner">
          <button class="btn btn-ghost btn-sm" id="btn-exit-arena" aria-label="Salir de la sesión">✕</button>
          <div class="arena-progress-bar" aria-hidden="true">
            <div class="arena-progress-fill" style="width:${progressPct}%"></div>
          </div>
          <span class="arena-counter">${sess.index + 1} / ${sess.questions.length}</span>
          ${
            isSim
              ? `<span id="sim-timer-pill" class="timer-pill ${sess.remainingSeconds <= 300 ? 'warning' : ''}">⏱️ ${formatDuration(sess.remainingSeconds)}</span>`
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
          <span class="muted" style="font-size:0.8rem; font-weight:700;">ID #${q.id}</span>
          ${q.isReviewItem ? '<span class="badge badge-danger">🧠 Repaso inteligente</span>' : ''}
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
          ${isSim ? '<kbd>←</kbd> <kbd>→</kbd> para moverte entre preguntas' : '<kbd>Enter</kbd> o <kbd>→</kbd> para continuar'}
        </p>
      </div>

      ${
        !isSim && sess.revealed && currentAns
          ? `
        <div class="feedback-drawer ${currentAns.isCorrect ? 'is-correct' : 'is-wrong'}" role="status" aria-live="polite">
          <div class="feedback-inner">
            <div>
              <h2 class="feedback-heading" style="color:${currentAns.isCorrect ? 'var(--success-dark)' : 'var(--danger-dark)'};">
                ${currentAns.isCorrect ? '¡Correcto! +10 XP 🎉' : `Casi — La respuesta correcta es ${letters[q.respuesta_correcta]})`}
              </h2>
              <p class="feedback-exp">
                ${escapeHtml(q.explicacion_corta || `Respuesta correcta: ${q.opciones[q.respuesta_correcta]}`)}
              </p>
            </div>
            <button class="btn ${currentAns.isCorrect ? 'btn-success' : 'btn-primary'}" id="btn-next-question">
              ${sess.index + 1 < sess.questions.length ? 'Continuar →' : 'Ver resumen ✓'}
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
            <button class="btn btn-secondary btn-sm" id="btn-sim-prev" ${sess.index === 0 ? 'disabled' : ''}>← Anterior</button>
            <span class="muted" style="font-size:0.84rem; font-weight:800;">${answeredCount}/${sess.questions.length} respondidas</span>
            <div style="display:flex; gap:8px;">
              ${
                sess.index + 1 < sess.questions.length
                  ? `<button class="btn btn-secondary btn-sm" id="btn-sim-next">Siguiente →</button>`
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

    // Listeners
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

    // Modos práctica (quick / tarea / review): feedback inmediato
    if (sess.revealed) return;
    sess.answers[sess.index] = {
      questionId: q.id,
      selectedIndex: optIdx,
      isCorrect
    };
    sess.revealed = true;
    sess.xpEarned += isCorrect ? 10 : 2;
    renderArena();

    // Persistir respuesta (SQLite online o cola IndexedDB offline)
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
        showToast('🔥 ¡Meta diaria completada! +35 XP extra y racha asegurada.', 'success');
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

    // Construir desglose por tarea (1..5)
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

    let title = '¡Sesión completada! 🎉';
    let subtitle = `Has respondido ${correctAnswers} de ${totalQuestions} correctamente en ${formatDuration(durationSeconds)}.`;

    if (isSim) {
      title = passed ? '¡APTO en el Simulacro CCSE! 🇪🇸🎉' : 'Resultado: NO APTO (¡sigue practicando!)';
      subtitle = passed
        ? `Has superado el mínimo oficial de 15/25 aciertos (60%) con ${correctAnswers}/25 (${pct}%) en ${formatDuration(durationSeconds)}.`
        : `Has conseguido ${correctAnswers}/25 (${pct}%). Necesitas al menos 15 aciertos (60%) para aprobar. Tus fallos ya están en Repaso Inteligente.`;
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
              ? `<span class="badge badge-success" style="margin-bottom:10px;">🔥 ¡Meta diaria completada! Racha aumentada</span>`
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
              isSim ? (passed ? '#2D8A68' : '#CF3D4B') : '#D95D39',
              116,
              10,
              `${correctAnswers}/${totalQuestions}`
            )}
          </div>

          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin-bottom:18px;">
            <span class="badge badge-cobalt">⚡ +${sess.xpEarned} XP ganados</span>
            <span class="badge badge-amber">⏱️ ${formatDuration(durationSeconds)}</span>
            <span class="badge badge-success">🎯 ${pct}% acierto</span>
          </div>

          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <button class="btn btn-primary" id="btn-summary-home">Volver a la Ruta</button>
            <button class="btn btn-secondary" id="btn-summary-repeat">
              ${isSim ? '🔁 Hacer otro simulacro' : '⚡ Otra lección rápida'}
            </button>
          </div>
        </div>

        <div class="card section-gap">
          <h2 class="section-title" style="margin-bottom:14px;">📊 Desglose por tarea oficial</h2>
          ${CCSECharts.renderSimulacroBreakdownChart(breakdown, state.config?.tareas || state.dashboard?.tareas)}
        </div>

        <div class="card section-gap">
          <h2 class="section-title" style="margin-bottom:14px;">📝 Revisión detallada de preguntas</h2>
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
                  <div style="display:flex; justify-content:space-between; gap:8px; margin-bottom:6px;">
                    <span class="badge ${ok ? 'badge-success' : 'badge-danger'}">${ok ? '✓ Acierto' : '✕ Fallo'} · T${q.tarea} (#${q.id})</span>
                    ${
                      q.imagen
                        ? `<button class="btn btn-ghost btn-sm btn-review-img" data-src="/${escapeHtml(q.imagen)}" data-alt="${escapeHtml(q.imagen_alt || '')}" style="padding:2px 8px; min-height:26px;">🖼️ Ver gráfico</button>`
                        : ''
                    }
                  </div>
                  <p style="margin:0 0 6px; font-weight:800;">${idx + 1}. ${escapeHtml(q.pregunta)}</p>
                  ${!ok ? `<p style="margin:0 0 4px; font-size:0.86rem; color:var(--danger-dark);">Tu respuesta: ${escapeHtml(selectedTxt)}</p>` : ''}
                  <p style="margin:0 0 4px; font-size:0.86rem; color:var(--success-dark); font-weight:700;">
                    Correcta: ${letters[q.respuesta_correcta]}) ${escapeHtml(q.opciones[q.respuesta_correcta])}
                  </p>
                  ${q.explicacion_corta ? `<p class="muted" style="margin:0; font-size:0.84rem;">💡 ${escapeHtml(q.explicacion_corta)}</p>` : ''}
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

    document.getElementById('lightbox-close-btn').addEventListener('click', closeLightbox);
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

    // Atajos de teclado (1, 2, 3 para responder; Enter / Flechas para avanzar; Esc para cerrar modales)
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (!document.getElementById('lightbox-modal').classList.contains('hidden')) {
          closeLightbox();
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
    bindGlobalEvents();
    registerServiceWorker();
    await loadInitialData();

    // Deep-link desde notificación push o acceso directo de PWA (ej. /?launch=quick)
    const params = new URLSearchParams(window.location.search);
    const launch = params.get('launch');
    if (launch === 'quick' || launch === 'simulacro' || launch === 'review') {
      window.history.replaceState({}, '', '/');
      startSession(launch);
    }
  });
})();
