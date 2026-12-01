/**
 * CCSE Studio — Formulario B2B para Despachos de Extranjería (/partners)
 */
(function () {
  'use strict';
  let turnstileToken = '';

  fetch('/api/config')
    .then((r) => r.json())
    .then((cfg) => {
      if (!cfg || !cfg.turnstileSiteKey) return;
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => {
        if (window.turnstile) {
          window.turnstile.render('#turnstile-partner', {
            sitekey: cfg.turnstileSiteKey,
            theme: 'light',
            callback: (t) => {
              turnstileToken = t;
            }
          });
        }
      };
      document.head.appendChild(s);
    })
    .catch(() => {});

  const form = document.getElementById('partner-apply-form');
  const msgBox = document.getElementById('partner-form-msg');
  const submitBtn = document.getElementById('btn-partner-submit');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msgBox.className = 'hidden';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Enviando solicitud...';
    try {
      const res = await fetch('/api/partners/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firm_name: document.getElementById('p-firm').value.trim(),
          contact_name: document.getElementById('p-contact').value.trim(),
          email: document.getElementById('p-email').value.trim(),
          phone: document.getElementById('p-phone').value.trim(),
          city: document.getElementById('p-city').value.trim(),
          monthly_cases: document.getElementById('p-cases').value,
          model_interest: document.getElementById('p-model').value,
          message: document.getElementById('p-msg').value.trim(),
          website_hp: document.getElementById('p-hp').value,
          turnstileToken
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo enviar la solicitud.');
      msgBox.className = 'b2b-alert ok';
      msgBox.textContent = data.message || 'Solicitud enviada correctamente.';
      form.reset();
    } catch (err) {
      msgBox.className = 'b2b-alert err';
      msgBox.textContent = err.message;
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Solicitar mis 5 licencias piloto gratuitas';
    }
  });
})();
