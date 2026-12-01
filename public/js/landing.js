/**
 * CCSE Studio — Scripts interactivos de la Landing (100% compatible con CSP estricto)
 */
(function () {
  'use strict';

  // Detectar navegadores internos de Instagram / TikTok / Facebook
  if (/Instagram|FBAN|FBAV|musical_ly|Bytedance|TikTok/i.test(navigator.userAgent)) {
    const tip = document.getElementById('inapp-tip');
    if (tip) tip.classList.remove('hidden');
  }

  // Mini-demo interactiva en el Hero
  const opts = document.querySelectorAll('[data-demo-idx]');
  const fb = document.getElementById('demo-feedback');
  opts.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.demoIdx);
      const ok = idx === 1;
      opts.forEach((b, i) => {
        b.disabled = true;
        if (i === 1) b.classList.add('ok');
        else if (i === idx && !ok) b.classList.add('fail');
      });
      fb.className = `demo-feedback${ok ? '' : ' is-fail'}`;
      fb.innerHTML =
        `<strong>${ok ? '¡Correcto!' : 'La respuesta correcta es B) 500 000 firmas.'}</strong> ` +
        'El artículo 87.3 de la Constitución exige un mínimo de 500 000 firmas acreditadas para presentar una iniciativa legislativa popular.' +
        '<div style="margin-top:10px;"><a href="/app?launch=quick" class="btn btn-primary btn-sm">Seguir con mis 5 preguntas gratis →</a></div>';
    });
  });

  // Modales legales
  const docs = {
    terms: {
      title: 'Términos y Condiciones',
      html: '<p><strong>CCSE Studio</strong> ofrece una prueba gratuita de 5 preguntas y un <strong>Pack Completo por 14,99 € (pago único)</strong>, sin cuotas mensuales ni renovaciones automáticas.</p><p>El soporte incluido cubre exclusivamente incidencias técnicas de funcionamiento de la aplicación y no constituye asesoría jurídica ni tramitación ante organismos públicos.</p>'
    },
    independence: {
      title: 'Aviso de Independencia',
      html: '<p>CCSE Studio es una herramienta educativa independiente de estudio y apoyo. No está afiliada, patrocinada ni avalada oficialmente por el Instituto Cervantes ni por ningún organismo público.</p><p>Todos los enunciados, explicaciones, diagramas vectoriales e ilustraciones son de elaboración original propia alineados con las 5 tareas del temario 2026.</p>'
    },
    privacy: {
      title: 'Política de Privacidad',
      html: '<p>Para crear tu cuenta solicitamos tus datos básicos de acceso (<strong>Nombre, Apellidos, Correo electrónico, Teléfono y contraseña cifrada</strong>), utilizados exclusivamente para gestionar tu cuenta, recordar el desbloqueo del pago único de 14,99 € y atender soporte técnico por incidencias de la app. Nunca cedemos ni vendemos datos a terceros.</p>'
    }
  };

  const modal = document.getElementById('lp-legal-modal');
  const box = document.getElementById('lp-legal-content');
  function closeModal() {
    if (modal) modal.classList.add('hidden');
  }

  document.querySelectorAll('[data-lp-legal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = docs[btn.dataset.lpLegal] || docs.terms;
      box.innerHTML =
        `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">` +
        `<h2 id="lp-legal-title" style="margin:0; font-size:1.1rem;">${d.title}</h2>` +
        `<button type="button" class="btn btn-secondary btn-sm" id="lp-legal-close">Cerrar</button></div>` +
        `<div style="font-size:0.9rem; color:#374151; line-height:1.6;">${d.html}</div>`;
      document.getElementById('lp-legal-close').addEventListener('click', closeModal);
      modal.classList.remove('hidden');
    });
  });

  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target.id === 'lp-legal-modal') closeModal();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
})();
