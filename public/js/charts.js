/**
 * CCSE Studio — Gráficos vectoriales SVG sin dependencias externas (100% offline, cero solapamientos)
 */
(function (global) {
  'use strict';

  function renderProgressRing(pct, color = '#1B365D', size = 72, strokeWidth = 6.5, centerText = null) {
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (safePct / 100) * circumference;
    const label = centerText !== null ? centerText : `${safePct}%`;

    return `
      <svg class="progress-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Progreso ${safePct}%">
        <circle
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          fill="none"
          stroke="var(--ring-track)"
          stroke-width="${strokeWidth}"
        />
        <circle
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          fill="none"
          stroke="${color}"
          stroke-width="${strokeWidth}"
          stroke-linecap="round"
          stroke-dasharray="${circumference.toFixed(2)}"
          stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})"
          style="transition: stroke-dashoffset 0.55s cubic-bezier(.22,1,.36,1);"
        />
        <text
          x="50%"
          y="50%"
          dy="0.36em"
          text-anchor="middle"
          font-size="${Math.round(size * 0.21)}"
          font-weight="800"
          fill="var(--ink)"
        >${label}</text>
      </svg>
    `;
  }

  function renderTareaMasteryChart(tareas) {
    if (!Array.isArray(tareas) || tareas.length === 0) {
      return '<p class="muted">Sin datos todavía.</p>';
    }

    return `
      <div class="bar-chart-list" role="list" aria-label="Dominio por cada una de las 5 tareas oficiales">
        ${tareas
          .map((t) => {
            const mastery = t.mastery_pct || 0;
            const accLabel = t.accuracy_pct !== null && t.accuracy_pct !== undefined ? `${t.accuracy_pct}% precisión` : 'Sin intentos';
            return `
              <div class="bar-chart-row" role="listitem">
                <div class="bar-chart-meta">
                  <span class="bar-chart-title">
                    <span class="tarea-dot" style="background:${t.color}"></span>
                    <strong>${t.codigo}</strong> · ${t.nombreCorto}
                  </span>
                  <span class="bar-chart-nums">
                    <strong>${mastery}%</strong> dominio · <span class="muted">${accLabel}</span>
                  </span>
                </div>
                <div class="bar-track" aria-hidden="true">
                  <div class="bar-fill" style="width:${mastery}%; background:${t.color}"></div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderWeeklyActivityChart(last7Days, dailyGoal = 10) {
    if (!Array.isArray(last7Days) || last7Days.length === 0) {
      return '<p class="muted">Aún no hay actividad registrada esta semana.</p>';
    }

    const maxVal = Math.max(dailyGoal, ...last7Days.map((d) => d.questions_answered || 0), 5);
    const plotHeight = 148;
    const usableHeight = plotHeight - 24; // espacio superior limpio para el número encima de cada barra
    const goalFromBottomPx = Math.round((dailyGoal / maxVal) * usableHeight);
    const goalTopPx = plotHeight - goalFromBottomPx;
    const checkSvg = global.CCSEIcons ? global.CCSEIcons.icon('check', 11) : '✓';

    return `
      <div class="weekly-chart" role="img" aria-label="Actividad de los últimos 7 días frente a tu meta diaria de ${dailyGoal} preguntas">
        <div class="weekly-chart-legend">
          <span class="legend-item"><span class="legend-swatch" style="background:var(--success)"></span>Meta cumplida</span>
          <span class="legend-item"><span class="legend-swatch" style="background:var(--primary)"></span>En progreso</span>
          <span class="legend-item"><span class="legend-dash"></span>Meta diaria (${dailyGoal})</span>
        </div>
        <div class="weekly-chart-layout">
          <div class="weekly-y-axis" aria-hidden="true">
            <span class="weekly-y-max">${maxVal}</span>
            <span class="weekly-y-goal" style="top:${goalTopPx}px">${dailyGoal}</span>
            <span class="weekly-y-zero">0</span>
          </div>
          <div class="weekly-chart-stage">
            <div class="weekly-plot-area">
              <div class="weekly-goal-line" style="top:${goalTopPx}px"></div>
              ${last7Days
                .map((d) => {
                  const count = d.questions_answered || 0;
                  const barPx = count > 0 ? Math.max(8, Math.round((count / maxVal) * usableHeight)) : 3;
                  const barClass = d.goal_completed ? 'bar-done' : count > 0 ? 'bar-partial' : 'bar-empty';
                  return `
                    <div class="weekly-bar-col" title="${d.date}: ${count} preguntas (${d.accuracy_pct}% precisión)">
                      <span class="weekly-val">${count > 0 ? count : ''}</span>
                      <div class="weekly-bar ${barClass}" style="height:${barPx}px"></div>
                    </div>
                  `;
                })
                .join('')}
            </div>
            <div class="weekly-x-axis">
              ${last7Days
                .map(
                  (d) =>
                    `<span class="weekly-day ${d.goal_completed ? 'is-done' : ''}">${d.label}${d.goal_completed ? checkSvg : ''}</span>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderSimulacroBreakdownChart(breakdown, tareasMeta) {
    if (!Array.isArray(breakdown) || breakdown.length === 0) return '';
    const metaById = Object.fromEntries((tareasMeta || []).map((t) => [t.id, t]));

    return `
      <div class="bar-chart-list">
        ${breakdown
          .map((item) => {
            const meta = metaById[item.tarea] || {
              codigo: `T${item.tarea}`,
              nombreCorto: `Tarea ${item.tarea}`,
              color: '#1B365D'
            };
            const pct = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
            return `
              <div class="bar-chart-row">
                <div class="bar-chart-meta">
                  <span class="bar-chart-title">
                    <span class="tarea-dot" style="background:${meta.color}"></span>
                    <strong>${meta.codigo}</strong> · ${meta.nombreCorto}
                  </span>
                  <span class="bar-chart-nums">
                    <strong>${item.correct}/${item.total}</strong> (${pct}%)
                  </span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${pct}%; background:${pct >= 60 ? 'var(--success)' : 'var(--danger)'}"></div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  global.CCSECharts = {
    renderProgressRing,
    renderTareaMasteryChart,
    renderWeeklyActivityChart,
    renderSimulacroBreakdownChart
  };
})(window);
