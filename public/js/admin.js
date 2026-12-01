/**
 * CCSE Studio — Frontend del Panel CMS & Mesa de Ayuda (/admin)
 */
(function () {
  'use strict';

  const ico = (name, size = 16) => (window.CCSEIcons ? CCSEIcons.icon(name, size) : '');

  const state = {
    admin: null,
    activeTab: 'overview', // overview | users | partners | coupons | tickets | system
    overview: null,
    users: [],
    userSearch: '',
    userPlanFilter: 'all',
    partners: [],
    partnerLeads: [],
    coupons: [],
    tickets: [],
    ticketFilter: 'all'
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info') {
    const stack = document.getElementById('admin-toast');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  async function adminFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && url !== '/api/admin/login' && url !== '/api/admin/me') {
        state.admin = null;
        renderLogin();
      }
      throw new Error(data.error || `Error HTTP ${res.status}`);
    }
    return data;
  }

  function openModal(html) {
    const modal = document.getElementById('admin-modal');
    const content = document.getElementById('admin-modal-content');
    content.innerHTML = html;
    modal.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('admin-modal').classList.add('hidden');
  }

  // ================= LOGIN VIEW =================
  function renderLogin(errorMsg = '') {
    const root = document.getElementById('admin-root');
    root.innerHTML = `
      <div class="login-shell">
        <div class="login-card">
          <div class="login-brand">
            <span class="brand-mark">${ico('brand', 20)}</span>
            <div>
              <div style="font-weight:800; font-size:1rem;">CCSE Studio</div>
              <div class="muted" style="font-size:0.76rem; font-weight:700;">CMS y Mesa de Ayuda Exclusiva</div>
            </div>
          </div>

          <h1 class="login-title">Acceso Administrador</h1>
          <p class="login-sub">Panel privado para gestionar registros, suscripciones, cupones, incidencias y reportes.</p>

          ${errorMsg ? `<div class="alert-banner error">${ico('xCircle', 16)} <span>${esc(errorMsg)}</span></div>` : ''}

          <form id="admin-login-form">
            <div class="form-group">
              <label class="form-label" for="adm-email">Correo de administrador</label>
              <input id="adm-email" type="email" class="form-input" placeholder="admin@tudominio.com" required autocomplete="username" />
            </div>
            <div class="form-group">
              <label class="form-label" for="adm-pass">Contraseña</label>
              <input id="adm-pass" type="password" class="form-input" placeholder="••••••••••••" required autocomplete="current-password" />
            </div>
            <button type="submit" class="btn btn-primary btn-full" id="btn-adm-login" style="margin-top:6px; padding:11px;">
              ${ico('lock', 15)} Entrar al Panel CMS
            </button>
          </form>

          <p class="muted" style="font-size:0.76rem; margin:16px 0 0; text-align:center;">
            Acceso protegido mediante sesión firmada HttpOnly. <a href="/app" style="color:var(--primary); font-weight:700;">Volver a la app</a>
          </p>
        </div>
      </div>
    `;

    document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-adm-login');
      const email = document.getElementById('adm-email').value.trim();
      const password = document.getElementById('adm-pass').value;
      btn.disabled = true;
      btn.textContent = 'Verificando...';
      try {
        const res = await adminFetch('/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        state.admin = res.admin;
        await loadAllData();
        renderShell();
      } catch (err) {
        renderLogin(err.message);
      }
    });
  }

  // ================= DATA LOADING =================
  async function loadAllData() {
    const [ov, usr, prt, cpn, tkt] = await Promise.all([
      adminFetch('/api/admin/overview'),
      adminFetch(`/api/admin/users?search=${encodeURIComponent(state.userSearch)}&plan=${encodeURIComponent(state.userPlanFilter)}`),
      adminFetch('/api/admin/partners'),
      adminFetch('/api/admin/coupons'),
      adminFetch(`/api/admin/tickets?status=${encodeURIComponent(state.ticketFilter)}`)
    ]);
    state.overview = ov;
    state.users = usr.users || [];
    state.partners = prt.partners || [];
    state.partnerLeads = prt.leads || [];
    state.coupons = cpn.coupons || [];
    state.tickets = tkt.tickets || [];
  }

  async function refreshUsers() {
    const usr = await adminFetch(
      `/api/admin/users?search=${encodeURIComponent(state.userSearch)}&plan=${encodeURIComponent(state.userPlanFilter)}`
    );
    state.users = usr.users || [];
    renderActiveTab();
  }

  // ================= SIGNUPS 14-DAY SVG CHART =================
  function renderSignupsChart(days) {
    if (!Array.isArray(days) || days.length === 0) return '<p class="muted">Sin datos.</p>';
    const maxVal = Math.max(4, ...days.map((d) => d.count));
    const W = 560;
    const H = 170;
    const padL = 32;
    const padR = 10;
    const padT = 18;
    const yBase = 136;
    const plotW = W - padL - padR;
    const plotH = yBase - padT;
    const colW = plotW / days.length;
    const barW = Math.min(22, colW * 0.6);

    const bars = days
      .map((d, i) => {
        const cx = padL + i * colW + colW / 2;
        const x = cx - barW / 2;
        const h = d.count > 0 ? Math.max(5, (d.count / maxVal) * plotH) : 0;
        const y = yBase - h;
        return `
          <g>
            <title>${d.date}: ${d.count} registros</title>
            ${
              h > 0
                ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="#1B365D" />`
                : `<rect x="${x.toFixed(1)}" y="${yBase - 2}" width="${barW.toFixed(1)}" height="2" fill="#E2E8F0" />`
            }
            ${
              d.count > 0
                ? `<text x="${cx.toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="800" fill="#0F172A">${d.count}</text>`
                : ''
            }
            ${
              i % 2 === 0 || i === days.length - 1
                ? `<text x="${cx.toFixed(1)}" y="${yBase + 16}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#64748B">${d.label}</text>`
                : ''
            }
          </g>
        `;
      })
      .join('');

    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}">
        <line x1="${padL}" y1="${yBase}" x2="${W - padR}" y2="${yBase}" stroke="#CBD5E1" stroke-width="1" />
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" font-weight="700" fill="#64748B">${maxVal}</text>
        <text x="${padL - 6}" y="${yBase + 3}" text-anchor="end" font-size="10" font-weight="700" fill="#64748B">0</text>
        ${bars}
      </svg>
    `;
  }

  // ================= MAIN SHELL =================
  function renderShell() {
    const kpis = state.overview?.kpis || {};
    const health = state.overview?.systemHealth || {};
    const healthReadyCount = [
      health.adminEnvConfigured,
      health.stripeConfigured,
      health.mailerConfigured,
      health.cloudSyncConfigured,
      health.turnstileConfigured
    ].filter(Boolean).length;

    const modules = [
      {
        id: 'overview',
        icon: 'chart',
        bg: 'var(--primary-soft)',
        color: 'var(--primary)',
        title: 'Resumen y Reportes',
        desc: 'KPIs, ingresos, altas y CSV',
        stat: `${Number(kpis.estimatedRevenueEur || 0).toFixed(0)} €`,
        alert: false
      },
      {
        id: 'users',
        icon: 'users',
        bg: 'var(--success-soft)',
        color: 'var(--success)',
        title: 'Usuarios y Planes',
        desc: 'Altas, Pack Completo y claves',
        stat: `${kpis.totalUsers || 0} reg.`,
        alert: false
      },
      {
        id: 'partners',
        icon: 'briefcase',
        bg: 'var(--primary-soft)',
        color: 'var(--primary)',
        title: 'Despachos B2B',
        desc: 'Partners, pilotos y co-branding',
        stat: (kpis.newPartnerLeads || 0) > 0 ? `${kpis.newPartnerLeads} sol.` : `${kpis.activePartners || 0} act.`,
        alert: (kpis.newPartnerLeads || 0) > 0
      },
      {
        id: 'coupons',
        icon: 'creditCard',
        bg: 'var(--amber-soft)',
        color: 'var(--amber)',
        title: 'Cupones',
        desc: 'Códigos promocionales y becas',
        stat: `${kpis.activeCoupons || 0} act.`,
        alert: false
      },
      {
        id: 'tickets',
        icon: 'mail',
        bg: 'var(--danger-soft)',
        color: 'var(--danger)',
        title: 'Mesa de Ayuda',
        desc: 'Incidencias técnicas de alumnos',
        stat: (kpis.openTickets || 0) > 0 ? `${kpis.openTickets} abiertos` : 'Al día',
        alert: (kpis.openTickets || 0) > 0
      },
      {
        id: 'system',
        icon: 'settings',
        bg: '#F1F5F9',
        color: '#334155',
        title: 'Sistema y Render',
        desc: 'Stripe, correo, nube y seguridad',
        stat: `${healthReadyCount}/5 OK`,
        alert: false
      }
    ];

    const root = document.getElementById('admin-root');
    root.innerHTML = `
      <header class="cms-header">
        <div class="cms-header-inner">
          <div class="cms-brand">
            <span class="brand-mark">${ico('brand', 16)}</span>
            <span>CCSE Studio</span>
            <span class="cms-brand-badge">CMS · Mesa de Ayuda</span>
          </div>
          <div class="cms-header-actions">
            <span>${ico('user', 14)} ${esc(state.admin.email)}</span>
            <a href="/app" target="_blank" rel="noopener" class="btn btn-header btn-sm">${ico('arrowRight', 13)} Abrir App</a>
            <button type="button" class="btn btn-header btn-sm" id="btn-adm-refresh">${ico('refresh', 13)} Actualizar</button>
            <button type="button" class="btn btn-header btn-sm" id="btn-adm-logout">Cerrar sesión</button>
          </div>
        </div>
      </header>

      <section class="cms-modules-wrap" aria-label="Módulos de administración">
        <div class="cms-modules-heading">
          <span>Módulos de gestión</span>
          <span>6 módulos</span>
        </div>
        <div class="cms-modules-grid">
          ${modules
            .map(
              (m) => `
            <button type="button" class="module-card ${state.activeTab === m.id ? 'active' : ''}" data-tab="${m.id}">
              <div class="module-card-top">
                <span class="module-ico" style="background:${m.bg}; color:${m.color};">${ico(m.icon, 17)}</span>
                <span class="module-stat ${m.alert ? 'alert' : ''}">${esc(m.stat)}</span>
              </div>
              <div>
                <div class="module-title">${esc(m.title)}</div>
                <div class="module-desc">${esc(m.desc)}</div>
              </div>
            </button>
          `
            )
            .join('')}
        </div>
      </section>

      <main class="cms-main" id="cms-content"></main>
    `;

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.dataset.tab;
        renderShell();
      });
    });

    document.getElementById('btn-adm-refresh').addEventListener('click', async () => {
      try {
        await loadAllData();
        renderShell();
        showToast('Datos actualizados.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    document.getElementById('btn-adm-logout').addEventListener('click', async () => {
      await adminFetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
      state.admin = null;
      renderLogin();
    });

    renderActiveTab();
  }

  function renderActiveTab() {
    const container = document.getElementById('cms-content');
    if (!container) return;
    if (state.activeTab === 'overview') renderOverviewTab(container);
    else if (state.activeTab === 'users') renderUsersTab(container);
    else if (state.activeTab === 'partners') renderPartnersTab(container);
    else if (state.activeTab === 'coupons') renderCouponsTab(container);
    else if (state.activeTab === 'tickets') renderTicketsTab(container);
    else if (state.activeTab === 'system') renderSystemTab(container);
  }

  // ================= TAB 1: OVERVIEW & REPORTS =================
  function renderOverviewTab(container) {
    const { kpis, signups14Days, hardestQuestions, recentAudit, systemHealth } = state.overview;

    container.innerHTML = `
      ${
        !systemHealth.adminEnvConfigured
          ? `<div class="alert-banner warn">${ico('info', 16)} <div><strong>Modo credenciales locales activo:</strong> En Render añade <code>ADMIN_EMAIL</code> y <code>ADMIN_PASSWORD</code> en <em>Environment Variables</em> para fijar tu acceso definitivo.</div></div>`
          : ''
      }

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Usuarios registrados</div>
          <div class="kpi-value">${kpis.totalUsers}</div>
          <div class="kpi-sub">+${kpis.regToday} hoy · +${kpis.regLast7} últimos 7 días</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Pack Completo (Pago)</div>
          <div class="kpi-value" style="color:var(--success);">${kpis.premiumUsers}</div>
          <div class="kpi-sub">Conversión: ${kpis.conversionPct}% (${kpis.freeUsers} en prueba)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Ingresos estimados</div>
          <div class="kpi-value" style="color:var(--primary);">${kpis.estimatedRevenueEur.toFixed(2)} €</div>
          <div class="kpi-sub">Base 14,99 € pago único</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Simulacros / Respuestas</div>
          <div class="kpi-value">${kpis.totalSimulacros}</div>
          <div class="kpi-sub">${kpis.passedSimulacros} APTOS · ${kpis.totalAnswers} resp. totales</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${ico('chart', 17)} Altas diarias (últimos 14 días)</h2>
            <a href="/api/admin/export/users.csv" class="btn btn-secondary btn-sm">${ico('download', 14)} Exportar usuarios CSV</a>
          </div>
          ${renderSignupsChart(signups14Days)}
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${ico('clipboard', 17)} Últimas acciones de administración</h2>
          </div>
          ${
            recentAudit.length === 0
              ? '<p class="muted" style="font-size:0.84rem;">Aún no hay registros en el historial.</p>'
              : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Fecha</th><th>Acción</th><th>Detalle</th></tr></thead>
                <tbody>
                  ${recentAudit
                    .slice(0, 8)
                    .map(
                      (a) => `
                    <tr>
                      <td style="white-space:nowrap; font-size:0.76rem;" class="muted">${esc(a.created_at)}</td>
                      <td><span class="badge badge-neutral">${esc(a.action)}</span></td>
                      <td style="font-size:0.8rem;">${esc(a.details || a.target_id || '—')}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ico('target', 17)} Top 10 preguntas con mayor tasa de fallo</h2>
          <span class="badge badge-neutral">Reporte pedagógico</span>
        </div>
        ${
          hardestQuestions.length === 0
            ? '<p class="muted" style="font-size:0.84rem;">Todavía no hay suficientes respuestas falladas para generar este informe.</p>'
            : `
          <div class="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Tarea</th><th>Enunciado</th><th>Fallos / Intentos</th><th>Tasa de fallo</th></tr></thead>
              <tbody>
                ${hardestQuestions
                  .map(
                    (q) => `
                  <tr>
                    <td><strong>#${q.id}</strong></td>
                    <td><span class="badge badge-primary">T${q.tarea}</span></td>
                    <td>${esc(q.pregunta)}</td>
                    <td>${q.total_wrong} / ${q.total_attempts}</td>
                    <td><span class="badge ${q.error_rate_pct >= 50 ? 'badge-danger' : 'badge-amber'}">${q.error_rate_pct}%</span></td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </div>
    `;
  }

  // ================= TAB 2: USERS & SUBSCRIPTIONS =================
  function renderUsersTab(container) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ico('users', 17)} Gestión de Estudiantes y Suscripciones</h2>
          <a href="/api/admin/export/users.csv" class="btn btn-secondary btn-sm">${ico('download', 14)} Descargar CSV</a>
        </div>

        <div class="toolbar">
          <input type="search" id="usr-search" class="form-input" placeholder="Buscar por nombre, apellidos, correo o teléfono..." value="${esc(state.userSearch)}" />
          <select id="usr-plan" class="form-select" style="width:auto; min-width:170px;">
            <option value="all" ${state.userPlanFilter === 'all' ? 'selected' : ''}>Todos los planes</option>
            <option value="premium" ${state.userPlanFilter === 'premium' ? 'selected' : ''}>Solo Pack Completo</option>
            <option value="free" ${state.userPlanFilter === 'free' ? 'selected' : ''}>Solo Prueba gratuita</option>
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="btn-usr-filter">${ico('search', 14)} Buscar</button>
        </div>

        ${
          state.users.length === 0
            ? '<p class="muted" style="font-size:0.86rem;">No se encontraron usuarios con ese filtro.</p>'
            : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Contacto</th>
                  <th>Plan</th>
                  <th>Actividad</th>
                  <th>Acciones Mesa de Ayuda</th>
                </tr>
              </thead>
              <tbody>
                ${state.users
                  .map(
                    (u) => `
                  <tr>
                    <td>
                      <strong>${esc(u.nombre)} ${esc(u.apellidos)}</strong>
                      <div class="muted" style="font-size:0.75rem;">ID #${u.id} · Alta: ${esc(String(u.created_at).slice(0, 10))}</div>
                      ${u.notes ? `<div style="font-size:0.75rem; color:var(--primary); margin-top:3px;">Nota: ${esc(u.notes)}</div>` : ''}
                    </td>
                    <td>
                      <div>${esc(u.email)}</div>
                      <div class="muted" style="font-size:0.78rem;">${esc(u.telefono)}</div>
                      <div style="margin-top:3px;">
                        <span class="badge ${u.has_password ? 'badge-neutral' : 'badge-amber'}">
                          ${u.has_password ? 'Con contraseña' : 'Sin contraseña'}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span class="badge ${u.is_premium ? 'badge-success' : 'badge-amber'}">
                        ${u.is_premium ? 'Pack Completo' : `Prueba (${u.preguntas_gratis_usadas}/5)`}
                      </span>
                    </td>
                    <td style="font-size:0.78rem;">
                      <div><strong>${u.total_xp || 0} XP</strong> · ${u.sessions_count || 0} sesiones</div>
                      <div class="muted">Último acceso: ${u.last_login_at ? esc(String(u.last_login_at).slice(0, 16)) : '—'}</div>
                    </td>
                    <td>
                      <div class="actions-row">
                        <button type="button" class="btn btn-sm ${u.is_premium ? 'btn-secondary' : 'btn-success'} btn-toggle-premium" data-id="${u.id}" data-premium="${u.is_premium ? 1 : 0}">
                          ${u.is_premium ? 'Revocar Pack' : 'Activar Pack'}
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm btn-reset-user" data-id="${u.id}">
                          ${ico('lock', 13)} Recuperar clave
                        </button>
                        <button type="button" class="btn btn-secondary btn-sm btn-edit-user" data-id="${u.id}">Editar</button>
                        <button type="button" class="btn btn-ghost btn-sm btn-del-user" data-id="${u.id}" style="color:var(--danger);">${ico('trash', 13)}</button>
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </div>
    `;

    const doFilter = () => {
      state.userSearch = document.getElementById('usr-search').value.trim();
      state.userPlanFilter = document.getElementById('usr-plan').value;
      refreshUsers().catch((err) => showToast(err.message, 'error'));
    };
    document.getElementById('btn-usr-filter').addEventListener('click', doFilter);
    document.getElementById('usr-plan').addEventListener('change', doFilter);
    document.getElementById('usr-search').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doFilter();
    });

    container.querySelectorAll('.btn-toggle-premium').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const currentlyPremium = btn.dataset.premium === '1';
        try {
          await adminFetch(`/api/admin/users/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_premium: !currentlyPremium })
          });
          await loadAllData();
          renderShell();
          showToast(currentlyPremium ? 'Pack Completo revocado.' : 'Pack Completo activado correctamente.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.btn-edit-user').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = state.users.find((x) => x.id === Number(btn.dataset.id));
        if (u) openEditUserModal(u);
      });
    });

    container.querySelectorAll('.btn-reset-user').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = state.users.find((x) => x.id === Number(btn.dataset.id));
        if (u) openResetUserModal(u);
      });
    });

    container.querySelectorAll('.btn-del-user').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const u = state.users.find((x) => x.id === id);
        if (!confirm(`¿Eliminar permanentemente la cuenta de ${u?.email || id}?`)) return;
        try {
          await adminFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
          await loadAllData();
          renderShell();
          showToast('Cuenta eliminada.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function openEditUserModal(u) {
    openModal(`
      <div class="card-header">
        <h2 class="card-title">${ico('user', 17)} Editar ficha de usuario #${u.id}</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="m-close">${ico('x', 16)}</button>
      </div>
      <form id="m-edit-user-form">
        <div class="form-group">
          <label class="form-label">Nombre</label>
          <input id="eu-nombre" class="form-input" value="${esc(u.nombre)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Apellidos</label>
          <input id="eu-apellidos" class="form-input" value="${esc(u.apellidos)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Correo electrónico</label>
          <input id="eu-email" type="email" class="form-input" value="${esc(u.email)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Teléfono</label>
          <input id="eu-telefono" class="form-input" value="${esc(u.telefono)}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Notas internas de Mesa de Ayuda</label>
          <textarea id="eu-notes" rows="3" class="form-textarea" placeholder="Ej. Pago verificado por transferencia, cambio de correo solicitado...">${esc(u.notes || '')}</textarea>
        </div>
        <div class="actions-row" style="justify-content:flex-end;">
          <button type="button" class="btn btn-secondary" id="m-cancel">Cancelar</button>
          <button type="submit" class="btn btn-primary">Guardar cambios</button>
        </div>
      </form>
    `);

    document.getElementById('m-close').addEventListener('click', closeModal);
    document.getElementById('m-cancel').addEventListener('click', closeModal);
    document.getElementById('m-edit-user-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await adminFetch(`/api/admin/users/${u.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            nombre: document.getElementById('eu-nombre').value.trim(),
            apellidos: document.getElementById('eu-apellidos').value.trim(),
            email: document.getElementById('eu-email').value.trim(),
            telefono: document.getElementById('eu-telefono').value.trim(),
            notes: document.getElementById('eu-notes').value.trim()
          })
        });
        closeModal();
        await loadAllData();
        renderShell();
        showToast('Ficha de usuario actualizada.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  function openResetUserModal(u) {
    openModal(`
      <div class="card-header">
        <h2 class="card-title">${ico('lock', 17)} Mesa de Ayuda · Recuperar acceso</h2>
        <button type="button" class="btn btn-ghost btn-sm" id="m-close">${ico('x', 16)}</button>
      </div>
      <p style="font-size:0.86rem; margin-top:0;">Usuario: <strong>${esc(u.nombre)} ${esc(u.apellidos)}</strong> (${esc(u.email)})</p>

      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-gen-code-only">Generar código + enlace (24h)</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-gen-code-email">${ico('mail', 14)} Generar y enviar por correo</button>
      </div>

      <div id="reset-result-box"></div>

      <hr style="border:none; border-top:1px solid var(--border); margin:16px 0;" />
      <form id="m-temp-pass-form">
        <label class="form-label">O asignar contraseña temporal directamente</label>
        <div style="display:flex; gap:8px;">
          <input type="text" id="m-temp-pass" class="form-input" placeholder="Mínimo 6 caracteres" minlength="6" required />
          <button type="submit" class="btn btn-secondary btn-sm">Fijar clave</button>
        </div>
      </form>
    `);

    document.getElementById('m-close').addEventListener('click', closeModal);

    async function triggerReset(sendEmail) {
      const box = document.getElementById('reset-result-box');
      box.innerHTML = '<p class="muted" style="font-size:0.82rem;">Generando código...</p>';
      try {
        const res = await adminFetch(`/api/admin/users/${u.id}/reset-code`, {
          method: 'POST',
          body: JSON.stringify({ sendEmail })
        });
        box.innerHTML = `
          <div class="code-box">
            <div style="font-size:0.75rem; font-weight:800; color:var(--muted);">CÓDIGO TEMPORAL (VÁLIDO 24H)</div>
            <div class="big-code">${esc(res.code)}</div>
            <div style="font-size:0.78rem; margin:6px 0 8px;">Enlace directo para el alumno:<br/><code>${esc(res.resetUrl)}</code></div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn btn-primary btn-sm" id="btn-copy-reset-link">Copiar enlace</button>
              <span class="muted" style="font-size:0.76rem;">
                ${sendEmail ? (res.emailSent ? 'Correo enviado correctamente.' : 'Correo no configurado (comparte el enlace manualmente).') : 'Listo para compartir por WhatsApp o correo.'}
              </span>
            </div>
          </div>
        `;
        document.getElementById('btn-copy-reset-link').addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(res.resetUrl);
            showToast('Enlace de recuperación copiado.', 'success');
          } catch {
            showToast('Copia manualmente el enlace mostrado.', 'info');
          }
        });
      } catch (err) {
        box.innerHTML = `<div class="alert-banner error">${esc(err.message)}</div>`;
      }
    }

    document.getElementById('btn-gen-code-only').addEventListener('click', () => triggerReset(false));
    document.getElementById('btn-gen-code-email').addEventListener('click', () => triggerReset(true));

    document.getElementById('m-temp-pass-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const newPassword = document.getElementById('m-temp-pass').value;
      try {
        await adminFetch(`/api/admin/users/${u.id}/set-password`, {
          method: 'POST',
          body: JSON.stringify({ newPassword })
        });
        showToast('Contraseña temporal asignada correctamente.', 'success');
        closeModal();
        await loadAllData();
        renderShell();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // ================= TAB: DESPACHOS B2B / PARTNERS =================
  function renderPartnersTab(container) {
    const planLabel = {
      prepaid: 'Pack Prepago',
      cobranded: 'Co-Branded (99 €/mes)',
      affiliate: 'Afiliado'
    };
    const leadStatusMap = {
      new: { cls: 'badge-danger', text: 'Nueva' },
      pilot: { cls: 'badge-amber', text: 'En piloto' },
      client: { cls: 'badge-success', text: 'Cliente' },
      archived: { cls: 'badge-neutral', text: 'Archivada' }
    };

    container.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${ico('briefcase', 17)} Alta de Despacho / Partner B2B</h2>
            <a href="/partners" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">${ico('arrowRight', 13)} Ver dossier /partners</a>
          </div>
          <form id="partner-create-form">
            <div class="form-group">
              <label class="form-label">Nombre del despacho o gestoría *</label>
              <input id="pt-firm" class="form-input" placeholder="Ej. Bufete García Extranjería" required />
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div class="form-group">
                <label class="form-label">Subtítulo co-branding</label>
                <input id="pt-tag" class="form-input" value="Extranjería y Nacionalidad" />
              </div>
              <div class="form-group">
                <label class="form-label">Modalidad</label>
                <select id="pt-plan" class="form-select">
                  <option value="prepaid">Pack Prepago / Piloto</option>
                  <option value="cobranded">Plan Co-Branded (99 €/mes)</option>
                  <option value="affiliate">Afiliado (comisión por venta)</option>
                </select>
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px;">
              <div class="form-group">
                <label class="form-label">Código cupón (opcional)</label>
                <input id="pt-code" class="form-input" placeholder="Auto si vacío" maxlength="24" />
              </div>
              <div class="form-group">
                <label class="form-label">Licencias / Plazas</label>
                <input id="pt-seats" type="number" min="1" max="10000" value="5" class="form-input" required />
              </div>
              <div class="form-group">
                <label class="form-label">Comisión € (Afiliado)</label>
                <input id="pt-comm" type="number" min="0" max="14.99" step="0.5" value="4" class="form-input" />
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div class="form-group">
                <label class="form-label">Contacto</label>
                <input id="pt-contact" class="form-input" placeholder="Nombre del socio/abogado" />
              </div>
              <div class="form-group">
                <label class="form-label">Correo / Teléfono</label>
                <input id="pt-email" class="form-input" placeholder="correo@despacho.es" />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Notas internas</label>
              <input id="pt-notes" class="form-input" placeholder="Ej. Piloto gratuito 5 plazas · Seguimiento el viernes" />
            </div>
            <button type="submit" class="btn btn-primary">${ico('plus', 15)} Crear despacho y generar enlace + cupón</button>
          </form>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${ico('mail', 17)} Solicitudes de Piloto desde /partners (${state.partnerLeads.length})</h2>
          </div>
          ${
            state.partnerLeads.length === 0
              ? '<p class="muted" style="font-size:0.84rem;">Aún no hay solicitudes entrantes. Comparte <code>/partners</code> con despachos de extranjería para captar pilotos gratuitos de 5 licencias.</p>'
              : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Despacho</th><th>Interés</th><th>Estado</th><th>Acciones</th></tr></thead>
                <tbody>
                  ${state.partnerLeads
                    .map((l) => {
                      const st = leadStatusMap[l.status] || leadStatusMap.new;
                      return `
                        <tr>
                          <td>
                            <strong>${esc(l.firm_name)}</strong>
                            <div class="muted" style="font-size:0.75rem;">${esc(l.contact_name)} · ${esc(l.email)}${l.city ? ` · ${esc(l.city)}` : ''}</div>
                            ${l.phone ? `<div class="muted" style="font-size:0.74rem;">Tel: ${esc(l.phone)}</div>` : ''}
                          </td>
                          <td style="font-size:0.78rem;">
                            <div>${esc(planLabel[l.model_interest] || l.model_interest)}</div>
                            <div class="muted">${esc(l.monthly_cases || '—')}</div>
                          </td>
                          <td><span class="badge ${st.cls}">${st.text}</span></td>
                          <td>
                            <div class="actions-row">
                              <button type="button" class="btn btn-primary btn-sm btn-lead-to-pilot" data-lead="${l.id}">Cargar piloto</button>
                              <select class="form-select btn-lead-status" data-lead="${l.id}" style="width:auto; padding:4px 8px; font-size:0.75rem;">
                                <option value="new" ${l.status === 'new' ? 'selected' : ''}>Nueva</option>
                                <option value="pilot" ${l.status === 'pilot' ? 'selected' : ''}>En piloto</option>
                                <option value="client" ${l.status === 'client' ? 'selected' : ''}>Cliente</option>
                                <option value="archived" ${l.status === 'archived' ? 'selected' : ''}>Archivada</option>
                              </select>
                            </div>
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          `
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ico('users', 17)} Despachos Partners Activos (${state.partners.length})</h2>
        </div>
        ${
          state.partners.length === 0
            ? '<p class="muted" style="font-size:0.85rem;">Crea arriba tu primer despacho partner para obtener su enlace co-branded y código exclusivo de licencias.</p>'
            : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Despacho y enlace Co-Branded</th>
                  <th>Modalidad</th>
                  <th>Cupón y plazas</th>
                  <th>Alumnos / Comisión</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                ${state.partners
                  .map((p) => {
                    const isSponsored = p.plan_type !== 'affiliate' && p.coupon_code;
                    const shareUrl = isSponsored
                      ? `${window.location.origin}/app?partner=${p.slug}&code=${encodeURIComponent(p.coupon_code)}`
                      : `${window.location.origin}/app?partner=${p.slug}`;
                    return `
                      <tr>
                        <td>
                          <strong>${esc(p.firm_name)}</strong>
                          <span class="badge ${p.is_active ? 'badge-success' : 'badge-neutral'}" style="margin-left:6px;">${p.is_active ? 'Activo' : 'Pausado'}</span>
                          <div class="muted" style="font-size:0.75rem;">${esc(p.tagline)}</div>
                          <div style="font-size:0.74rem; margin-top:4px;"><code>${esc(shareUrl)}</code></div>
                          ${isSponsored ? '<div class="muted" style="font-size:0.71rem; margin-top:2px;">Activación automática sin pantalla de pago al registrarse.</div>' : ''}
                        </td>
                        <td><span class="badge badge-primary">${esc(planLabel[p.plan_type] || p.plan_type)}</span></td>
                        <td style="font-size:0.8rem;">
                          ${p.coupon_code ? `<strong>${esc(p.coupon_code)}</strong><div class="muted">${p.coupon_uses ?? p.used_seats ?? 0} / ${p.coupon_max_uses ?? p.max_seats} usos</div>` : '<span class="muted">Solo enlace</span>'}
                        </td>
                        <td style="font-size:0.8rem;">
                          <div><strong>${p.registered_users || 0}</strong> reg. · <strong>${p.premium_users || 0}</strong> Pack</div>
                          ${p.plan_type === 'affiliate' ? `<div class="muted">Comisión: ${Number(p.estimated_commission_eur || 0).toFixed(2)} €</div>` : ''}
                        </td>
                        <td>
                          <div class="actions-row">
                            <button type="button" class="btn btn-secondary btn-sm btn-copy-partner" data-url="${esc(shareUrl)}" data-code="${esc(p.coupon_code || '')}">Copiar enlace</button>
                            <button type="button" class="btn btn-secondary btn-sm btn-add-seats" data-id="${p.id}" data-seats="${p.max_seats}">+10 plazas</button>
                            <button type="button" class="btn btn-secondary btn-sm btn-toggle-partner" data-id="${p.id}" data-active="${p.is_active ? 1 : 0}">${p.is_active ? 'Pausar' : 'Activar'}</button>
                            <button type="button" class="btn btn-ghost btn-sm btn-del-partner" data-id="${p.id}" style="color:var(--danger);">${ico('trash', 13)}</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </div>
    `;

    document.getElementById('partner-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await adminFetch('/api/admin/partners', {
          method: 'POST',
          body: JSON.stringify({
            firm_name: document.getElementById('pt-firm').value.trim(),
            tagline: document.getElementById('pt-tag').value.trim(),
            plan_type: document.getElementById('pt-plan').value,
            coupon_code: document.getElementById('pt-code').value.trim().toUpperCase(),
            max_seats: Number(document.getElementById('pt-seats').value || 5),
            commission_eur: Number(document.getElementById('pt-comm').value || 0),
            contact_name: document.getElementById('pt-contact').value.trim(),
            contact_email: document.getElementById('pt-email').value.trim(),
            notes: document.getElementById('pt-notes').value.trim()
          })
        });
        await loadAllData();
        renderShell();
        showToast('Despacho partner creado con enlace co-branded y cupón activo.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    container.querySelectorAll('.btn-lead-to-pilot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const l = state.partnerLeads.find((x) => x.id === Number(btn.dataset.lead));
        if (!l) return;
        document.getElementById('pt-firm').value = l.firm_name || '';
        document.getElementById('pt-plan').value = l.model_interest || 'prepaid';
        document.getElementById('pt-seats').value = '5';
        document.getElementById('pt-contact').value = l.contact_name || '';
        document.getElementById('pt-email').value = l.email || '';
        document.getElementById('pt-notes').value = `Piloto desde /partners (${l.city || 'España'})`;
        document.getElementById('pt-firm').focus();
        showToast('Datos cargados en el formulario. Pulsa «Crear despacho» para activar sus 5 licencias.', 'info');
      });
    });

    container.querySelectorAll('.btn-lead-status').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = Number(sel.dataset.lead);
        try {
          await adminFetch(`/api/admin/partner-leads/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: sel.value })
          });
          await loadAllData();
          renderShell();
          showToast('Estado de solicitud actualizado.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.btn-copy-partner').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const text = btn.dataset.code
          ? `${btn.dataset.url} (Código de acceso: ${btn.dataset.code})`
          : btn.dataset.url;
        try {
          await navigator.clipboard.writeText(text);
          showToast('Enlace y código copiados para enviar al despacho.', 'success');
        } catch {
          showToast(text, 'info');
        }
      });
    });

    container.querySelectorAll('.btn-add-seats').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const nextSeats = Number(btn.dataset.seats || 5) + 10;
        try {
          await adminFetch(`/api/admin/partners/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ max_seats: nextSeats })
          });
          await loadAllData();
          renderShell();
          showToast(`Plazas ampliadas a ${nextSeats}.`, 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.btn-toggle-partner').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const active = btn.dataset.active === '1';
        try {
          await adminFetch(`/api/admin/partners/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_active: !active })
          });
          await loadAllData();
          renderShell();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.btn-del-partner').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        if (!confirm('¿Eliminar este despacho partner y su cupón vinculado?')) return;
        try {
          await adminFetch(`/api/admin/partners/${id}`, { method: 'DELETE' });
          await loadAllData();
          renderShell();
          showToast('Despacho eliminado.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  // ================= TAB 3: PROMO COUPONS =================
  function renderCouponsTab(container) {
    container.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${ico('plus', 17)} Crear código promocional</h2>
          </div>
          <form id="coupon-create-form">
            <div class="form-group">
              <label class="form-label">Código (ej. BECA2026, VIPMARIA)</label>
              <input id="cp-code" class="form-input" placeholder="SOLO LETRAS Y NÚMEROS" minlength="4" maxlength="24" required />
            </div>
            <div class="form-group">
              <label class="form-label">Descripción interna</label>
              <input id="cp-desc" class="form-input" placeholder="Ej. Acceso cortesía academia o sorteo Instagram" />
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div class="form-group">
                <label class="form-label">Máximo de usos</label>
                <input id="cp-max" type="number" min="1" max="10000" value="1" class="form-input" required />
              </div>
              <div class="form-group">
                <label class="form-label">Caducidad (opcional)</label>
                <input id="cp-exp" type="date" class="form-input" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary">${ico('check', 15)} Crear cupón activo</button>
          </form>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${ico('creditCard', 17)} Cupones existentes (${state.coupons.length})</h2>
          </div>
          ${
            state.coupons.length === 0
              ? '<p class="muted" style="font-size:0.85rem;">No has creado ningún código promocional todavía. Los antiguos códigos públicos de prueba ya están eliminados.</p>'
              : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Código</th><th>Usos</th><th>Estado</th><th>Acciones</th></tr></thead>
                <tbody>
                  ${state.coupons
                    .map(
                      (c) => `
                    <tr>
                      <td>
                        <strong>${esc(c.code)}</strong>
                        ${c.description ? `<div class="muted" style="font-size:0.75rem;">${esc(c.description)}</div>` : ''}
                        ${c.expires_at ? `<div class="muted" style="font-size:0.73rem;">Caduca: ${esc(c.expires_at.slice(0, 10))}</div>` : ''}
                      </td>
                      <td><strong>${c.current_uses} / ${c.max_uses}</strong></td>
                      <td><span class="badge ${c.is_active ? 'badge-success' : 'badge-neutral'}">${c.is_active ? 'Activo' : 'Pausado'}</span></td>
                      <td>
                        <div class="actions-row">
                          <button type="button" class="btn btn-secondary btn-sm btn-cp-toggle" data-id="${c.id}" data-active="${c.is_active ? 1 : 0}">
                            ${c.is_active ? 'Pausar' : 'Activar'}
                          </button>
                          <button type="button" class="btn btn-ghost btn-sm btn-cp-del" data-id="${c.id}" style="color:var(--danger);">${ico('trash', 13)}</button>
                        </div>
                      </td>
                    </tr>
                  `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
          }
        </div>
      </div>
    `;

    document.getElementById('coupon-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await adminFetch('/api/admin/coupons', {
          method: 'POST',
          body: JSON.stringify({
            code: document.getElementById('cp-code').value.trim().toUpperCase(),
            description: document.getElementById('cp-desc').value.trim(),
            max_uses: Number(document.getElementById('cp-max').value || 1),
            expires_at: document.getElementById('cp-exp').value || null
          })
        });
        await loadAllData();
        renderShell();
        showToast('Cupón promocional creado.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    container.querySelectorAll('.btn-cp-toggle').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        const active = btn.dataset.active === '1';
        try {
          await adminFetch(`/api/admin/coupons/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ is_active: !active })
          });
          await loadAllData();
          renderShell();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    container.querySelectorAll('.btn-cp-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.id);
        if (!confirm('¿Eliminar este cupón?')) return;
        try {
          await adminFetch(`/api/admin/coupons/${id}`, { method: 'DELETE' });
          await loadAllData();
          renderShell();
          showToast('Cupón eliminado.', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  // ================= TAB 4: SUPPORT TICKETS =================
  function renderTicketsTab(container) {
    const statusLabel = {
      open: { cls: 'badge-danger', text: 'Abierto' },
      in_progress: { cls: 'badge-amber', text: 'En curso' },
      resolved: { cls: 'badge-success', text: 'Resuelto' }
    };

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ico('mail', 17)} Mesa de Ayuda · Incidencias Técnicas</h2>
          <select id="tkt-filter" class="form-select" style="width:auto;">
            <option value="all" ${state.ticketFilter === 'all' ? 'selected' : ''}>Todos los tickets</option>
            <option value="open" ${state.ticketFilter === 'open' ? 'selected' : ''}>Abiertos</option>
            <option value="in_progress" ${state.ticketFilter === 'in_progress' ? 'selected' : ''}>En curso</option>
            <option value="resolved" ${state.ticketFilter === 'resolved' ? 'selected' : ''}>Resueltos</option>
          </select>
        </div>

        ${
          state.tickets.length === 0
            ? '<p class="muted" style="font-size:0.86rem;">No hay incidencias en esta categoría. Los estudiantes pueden enviar tickets desde <strong>Ajustes → Soporte técnico</strong> en la app.</p>'
            : `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Ticket</th><th>Estudiante</th><th>Asunto y detalle</th><th>Estado</th><th>Gestión</th></tr></thead>
              <tbody>
                ${state.tickets
                  .map((t) => {
                    const st = statusLabel[t.status] || statusLabel.open;
                    return `
                      <tr>
                        <td><strong>#${t.id}</strong><div class="muted" style="font-size:0.74rem;">${esc(String(t.created_at).slice(0, 16))}</div></td>
                        <td><strong>${esc(t.nombre)}</strong><div class="muted" style="font-size:0.78rem;">${esc(t.email)}</div></td>
                        <td>
                          <strong>${esc(t.subject)}</strong>
                          <div style="font-size:0.8rem; color:var(--ink-soft); margin-top:3px;">${esc(t.message)}</div>
                          ${t.admin_notes ? `<div style="font-size:0.76rem; color:var(--primary); margin-top:4px;">Nota soporte: ${esc(t.admin_notes)}</div>` : ''}
                        </td>
                        <td><span class="badge ${st.cls}">${st.text}</span></td>
                        <td>
                          <button type="button" class="btn btn-secondary btn-sm btn-manage-ticket" data-id="${t.id}">Gestionar</button>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </div>
    `;

    document.getElementById('tkt-filter').addEventListener('change', async (e) => {
      state.ticketFilter = e.target.value;
      const res = await adminFetch(`/api/admin/tickets?status=${encodeURIComponent(state.ticketFilter)}`);
      state.tickets = res.tickets || [];
      renderActiveTab();
    });

    container.querySelectorAll('.btn-manage-ticket').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = state.tickets.find((x) => x.id === Number(btn.dataset.id));
        if (!t) return;
        openModal(`
          <div class="card-header">
            <h2 class="card-title">Ticket #${t.id} · ${esc(t.subject)}</h2>
            <button type="button" class="btn btn-ghost btn-sm" id="m-close">${ico('x', 16)}</button>
          </div>
          <p style="font-size:0.84rem;"><strong>${esc(t.nombre)}</strong> (${esc(t.email)})</p>
          <div style="background:var(--bg); border:1px solid var(--border); border-radius:10px; padding:12px; font-size:0.84rem; margin-bottom:14px;">
            ${esc(t.message)}
          </div>
          <form id="m-tkt-form">
            <div class="form-group">
              <label class="form-label">Estado</label>
              <select id="tkt-status" class="form-select">
                <option value="open" ${t.status === 'open' ? 'selected' : ''}>Abierto</option>
                <option value="in_progress" ${t.status === 'in_progress' ? 'selected' : ''}>En curso</option>
                <option value="resolved" ${t.status === 'resolved' ? 'selected' : ''}>Resuelto</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Notas internas de resolución</label>
              <textarea id="tkt-notes" rows="3" class="form-textarea">${esc(t.admin_notes || '')}</textarea>
            </div>
            <div class="actions-row" style="justify-content:flex-end;">
              <a href="mailto:${encodeURIComponent(t.email)}?subject=${encodeURIComponent(`Re: ${t.subject} (#${t.id})`)}" class="btn btn-secondary btn-sm">${ico('mail', 14)} Responder por email</a>
              <button type="submit" class="btn btn-primary btn-sm">Guardar estado</button>
            </div>
          </form>
        `);
        document.getElementById('m-close').addEventListener('click', closeModal);
        document.getElementById('m-tkt-form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try {
            await adminFetch(`/api/admin/tickets/${t.id}`, {
              method: 'PATCH',
              body: JSON.stringify({
                status: document.getElementById('tkt-status').value,
                admin_notes: document.getElementById('tkt-notes').value.trim()
              })
            });
            closeModal();
            await loadAllData();
            renderShell();
            showToast('Ticket actualizado.', 'success');
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    });
  }

  // ================= TAB 5: SYSTEM & RENDER ENV CHECKLIST =================
  function renderSystemTab(container) {
    const h = state.overview.systemHealth;
    const items = [
      {
        title: 'Credenciales de Administrador en Render',
        vars: 'ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_SESSION_SECRET',
        ok: h.adminEnvConfigured,
        okText: 'Configuradas en entorno',
        pendingText: 'Usando archivo local (data/admin-local.json)'
      },
      {
        title: 'Pasarela de Pago Real (14,99 € pago único)',
        vars: 'STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET (o STRIPE_PAYMENT_LINK)',
        ok: h.stripeConfigured,
        okText: h.stripeWebhookConfigured ? 'Stripe + Webhook activos' : 'Stripe activo (falta STRIPE_WEBHOOK_SECRET)',
        pendingText: 'Pendiente de configurar en Render'
      },
      {
        title: 'Envío automático de correos (Recuperación de contraseña)',
        vars: 'RESEND_API_KEY + MAIL_FROM (o BREVO_API_KEY)',
        ok: h.mailerConfigured,
        okText: `Activo vía ${h.mailerProvider}`,
        pendingText: 'Pendiente (mientras tanto puedes generar enlaces manuales en Mesa de Ayuda)'
      },
      {
        title: 'Persistencia en la nube (Supabase / Disco Render)',
        vars: 'SUPABASE_URL + SUPABASE_SERVICE_KEY (o DATA_DIR en Render Disk)',
        ok: h.cloudSyncConfigured,
        okText: 'Sincronización nube activa',
        pendingText: 'SQLite local (en Render Free se reinicia al redesplegar)'
      },
      {
        title: 'Protección anti-bots (Cloudflare Turnstile)',
        vars: 'TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY',
        ok: h.turnstileConfigured,
        okText: 'Turnstile activo en formularios',
        pendingText: 'Opcional (rate-limit + honeypot ya activos)'
      }
    ];

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${ico('shield', 17)} Estado de producción y variables de entorno</h2>
          <span class="badge badge-primary">Paywall blindado · Sin códigos demo</span>
        </div>
        <div class="health-list">
          ${items
            .map(
              (it) => `
            <div class="health-item">
              <div>
                <strong>${esc(it.title)}</strong>
                <div class="muted" style="font-size:0.78rem; margin-top:2px;">Variables: <code>${esc(it.vars)}</code></div>
              </div>
              <span class="badge ${it.ok ? 'badge-success' : 'badge-amber'}">${it.ok ? it.okText : it.pendingText}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  // ================= BOOT =================
  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('admin-modal').addEventListener('click', (e) => {
      if (e.target.id === 'admin-modal') closeModal();
    });

    try {
      const me = await adminFetch('/api/admin/me');
      if (me.authenticated) {
        state.admin = me.admin;
        await loadAllData();
        renderShell();
        return;
      }
    } catch {
      /* No autenticado aún */
    }
    renderLogin();
  });
})();
