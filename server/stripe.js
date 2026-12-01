'use strict';

const crypto = require('crypto');

const PACK_AMOUNT_CENTS = 1499; // 14,99 € pago único

function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

async function createStripeCheckoutSession({ user, origin }) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;

  const baseUrl = (origin || process.env.APP_PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('payment_method_types[0]', 'card');
  params.set('line_items[0][price_data][currency]', 'eur');
  params.set('line_items[0][price_data][unit_amount]', String(PACK_AMOUNT_CENTS));
  params.set('line_items[0][price_data][product_data][name]', 'CCSE Studio — Pack Completo (Pago único)');
  params.set(
    'line_items[0][price_data][product_data][description]',
    '300 preguntas oficiales explicadas, simulacros ilimitados, recursos visuales originales, modo audio, mapa interactivo y soporte técnico por incidencias.'
  );
  params.set('line_items[0][quantity]', '1');
  params.set('success_url', `${baseUrl}/app?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
  params.set('cancel_url', `${baseUrl}/app?checkout=cancel`);

  if (user) {
    params.set('client_reference_id', String(user.id));
    if (user.email) params.set('customer_email', user.email);
    params.set('metadata[user_id]', String(user.id));
    params.set('metadata[email]', user.email || '');
  }

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params.toString()
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Error Stripe HTTP ${res.status}`);
  }

  return {
    id: data.id,
    url: data.url
  };
}

function verifyStripeSignature(rawBodyBuffer, sigHeader, webhookSecret) {
  if (!sigHeader || !webhookSecret) return false;

  const parts = {};
  sigHeader.split(',').forEach((kv) => {
    const [k, v] = kv.split('=');
    if (k && v) {
      if (!parts[k]) parts[k] = [];
      parts[k].push(v);
    }
  });

  const timestamp = parts.t && parts.t[0];
  const signatures = parts.v1 || [];
  if (!timestamp || signatures.length === 0) return false;

  // Rechazar eventos con más de 5 minutos de antigüedad
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - Number(timestamp)) > 300) return false;

  const payload = `${timestamp}.${rawBodyBuffer.toString('utf8')}`;
  const expected = crypto.createHmac('sha256', webhookSecret).update(payload, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');

  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
  });
}

module.exports = {
  PACK_AMOUNT_CENTS,
  isStripeConfigured,
  createStripeCheckoutSession,
  verifyStripeSignature
};
