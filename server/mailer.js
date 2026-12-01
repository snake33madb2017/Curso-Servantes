'use strict';

/**
 * CCSE Studio — Envío de correos transaccionales sin dependencias externas
 * Soporta Resend (RESEND_API_KEY) y Brevo (BREVO_API_KEY) sobre HTTPS nativo.
 */

function getMailerStatus() {
  if (process.env.RESEND_API_KEY) {
    return { configured: true, provider: 'resend', from: process.env.MAIL_FROM || 'CCSE Studio <onboarding@resend.dev>' };
  }
  if (process.env.BREVO_API_KEY) {
    return { configured: true, provider: 'brevo', from: process.env.MAIL_FROM || 'no-reply@ccsestudio.app' };
  }
  return { configured: false, provider: null, from: null };
}

function buildResetEmailHtml({ nombre, code, resetUrl, expiresLabel }) {
  const safeName = String(nombre || 'Estudiante').replace(/[<>]/g, '');
  return `
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#f5f7fa;color:#0f172a;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px;">
        <div style="font-size:13px;font-weight:700;color:#1B365D;letter-spacing:0.04em;text-transform:uppercase;margin-bottom:8px;">
          CCSE Studio · Recuperación de acceso
        </div>
        <h1 style="font-size:20px;margin:0 0 10px;color:#0f172a;">Restablece tu contraseña</h1>
        <p style="font-size:14px;line-height:1.55;color:#334155;margin:0 0 16px;">
          Hola ${safeName}, hemos recibido una solicitud para restablecer la contraseña de tu cuenta en CCSE Studio.
        </p>
        <div style="background:#edf2f8;border:1px solid #cbd5e1;border-radius:10px;padding:14px;text-align:center;margin:0 0 16px;">
          <div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:4px;">TU CÓDIGO TEMPORAL</div>
          <div style="font-size:28px;font-weight:900;letter-spacing:6px;color:#1B365D;">${code}</div>
          <div style="font-size:12px;color:#64748b;margin-top:4px;">Válido durante ${expiresLabel}</div>
        </div>
        <p style="margin:0 0 18px;text-align:center;">
          <a href="${resetUrl}" style="display:inline-block;background:#1B365D;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
            Crear nueva contraseña ahora
          </a>
        </p>
        <p style="font-size:12px;line-height:1.5;color:#64748b;margin:0;">
          Si no solicitaste este cambio, puedes ignorar este correo con seguridad; tu contraseña actual seguirá intacta.
        </p>
      </div>
    </div>
  `;
}

async function sendPasswordResetEmail({ to, nombre, code, resetUrl, expiresLabel = '15 minutos' }) {
  const status = getMailerStatus();
  const subject = `Tu código de recuperación CCSE Studio: ${code}`;
  const html = buildResetEmailHtml({ nombre, code, resetUrl, expiresLabel });

  if (!status.configured) {
    console.log(`📧 [Recuperación de contraseña sin SMTP/API] Destino: ${to} | Código: ${code} | Enlace: ${resetUrl}`);
    return { sent: false, provider: null, reason: 'not_configured' };
  }

  try {
    if (status.provider === 'resend') {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: status.from,
          to: [to],
          subject,
          html
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error('⚠️ Error Resend:', data);
        return { sent: false, provider: 'resend', reason: data.message || `HTTP ${res.status}` };
      }
      return { sent: true, provider: 'resend', id: data.id || null };
    }

    if (status.provider === 'brevo') {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          sender: { name: 'CCSE Studio', email: status.from },
          to: [{ email: to, name: nombre || 'Estudiante' }],
          subject,
          htmlContent: html
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        console.error('⚠️ Error Brevo:', data);
        return { sent: false, provider: 'brevo', reason: data.message || `HTTP ${res.status}` };
      }
      return { sent: true, provider: 'brevo', id: data.messageId || null };
    }
  } catch (err) {
    console.error('⚠️ Error enviando correo:', err.message);
    return { sent: false, provider: status.provider, reason: err.message };
  }

  return { sent: false, provider: null, reason: 'unknown' };
}

module.exports = {
  getMailerStatus,
  sendPasswordResetEmail
};
