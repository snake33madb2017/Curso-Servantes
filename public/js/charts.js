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

    const goal = Math.max(1, Number(dailyGoal) || 10);
    const maxData = Math.max(...last7Days.map((d) => Number(d.questions_answered) || 0), 0);
    const rawTop = Math.max(goal, maxData);
    // Dejar margen superior limpio (al menos +25% redondeado a múltiplo de 5) para que nunca choquen etiquetas ni barras
    const yMax = Math.max(goal + 5, Math.ceil((rawTop * 1.25) / 5) * 5);

    const W = 440;
    const H = 198;
    const padLeft = 40;
    const padRight = 14;
    const padTop = 22;
    const yBase = 156;
    const plotH = yBase - padTop;
    const plotW = W - padLeft - padRight;
    const colW = plotW / 7;
    const barW = Math.min(28, colW * 0.52);

    const toY = (val) => yBase - (Math.min(val, yMax) / yMax) * plotH;
    const yGoal = toY(goal);
    const showTopTick = Math.abs(yGoal - padTop) > 18;

    const barsSvg = last7Days
      .map((d, i) => {
        const count = Number(d.questions_answered) || 0;
        const cx = padLeft + colW * i + colW / 2;
        const x = cx - barW / 2;
        const barH = count > 0 ? Math.max(6, (count / yMax) * plotH) : 0;
        const y = yBase - barH;
        const fill = d.goal_completed ? '#1E6B52' : '#1B365D';
        const dayColor = d.goal_completed ? '#144D3A' : '#64748B';
        const dayText = `${d.label}${d.goal_completed ? ' ✓' : ''}`;

        return `
          <g>
            <title>${d.date}: ${count} preguntas (${d.accuracy_pct}% precisión)</title>
            ${
              barH > 0
                ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="4" fill="${fill}" />`
                : `<rect x="${x.toFixed(1)}" y="${(yBase - 3).toFixed(1)}" width="${barW.toFixed(1)}" height="3" rx="1.5" fill="#E2E8F0" />`
            }
            ${
              count > 0
                ? `<text x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0F172A" paint-order="stroke" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round">${count}</text>`
                : ''
            }
            <text x="${cx.toFixed(1)}" y="${(yBase + 22).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${dayColor}">${dayText}</text>
          </g>
        `;
      })
      .join('');

    return `
      <div class="weekly-chart" role="img" aria-label="Actividad de los últimos 7 días frente a tu meta diaria de ${goal} preguntas">
        <div class="weekly-chart-legend">
          <span class="legend-item"><span class="legend-swatch" style="background:var(--success)"></span>Meta cumplida</span>
          <span class="legend-item"><span class="legend-swatch" style="background:var(--primary)"></span>En progreso</span>
          <span class="legend-item"><span class="legend-dash"></span>Meta diaria (${goal})</span>
        </div>
        <svg class="weekly-svg" viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet" shape-rendering="geometricPrecision">
          <!-- Línea base -->
          <line x1="${padLeft}" y1="${yBase}" x2="${W - padRight}" y2="${yBase}" stroke="#CBD5E1" stroke-width="1.2" />

          <!-- Línea discontinua de meta diaria -->
          <line x1="${padLeft}" y1="${yGoal.toFixed(1)}" x2="${W - padRight}" y2="${yGoal.toFixed(1)}" stroke="#94A3B8" stroke-width="1.3" stroke-dasharray="4 4" />

          <!-- Eje Y izquierdo limpio sin solapamientos -->
          ${
            showTopTick
              ? `<text x="${padLeft - 8}" y="${padTop + 4}" text-anchor="end" font-size="10.5" font-weight="700" fill="#64748B">${yMax}</text>`
              : ''
          }
          <rect x="2" y="${(yGoal - 9).toFixed(1)}" width="${padLeft - 8}" height="18" rx="4" fill="#EDF2F8" />
          <text x="${(padLeft - 6) / 2 + 1}" y="${(yGoal + 3.5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#1B365D">${goal}</text>
          <text x="${padLeft - 8}" y="${yBase + 4}" text-anchor="end" font-size="10.5" font-weight="700" fill="#64748B">0</text>

          <!-- Barras y etiquetas -->
          ${barsSvg}
        </svg>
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
