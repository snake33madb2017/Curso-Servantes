'use strict';

/**
 * CCSE Studio — Adaptador opcional de persistencia en la nube (Supabase REST)
 *
 * Si se configuran SUPABASE_URL y SUPABASE_SERVICE_KEY en Render, sincroniza automáticamente
 * la tabla `users` (registros y estado `is_premium`) para sobrevivir reinicios del plan Free.
 * Sin variables configuradas, opera 100% en local con SQLite sin coste ni errores.
 */

function isCloudSyncEnabled() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
}

function supabaseHeaders() {
  return {
    apikey: process.env.SUPABASE_SERVICE_KEY,
    Authorization: `Bearer ${process.env.SUPABASE_SERVICE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates'
  };
}

async function syncUserToCloud(userRow) {
  if (!isCloudSyncEnabled() || !userRow) return false;
  try {
    const base = process.env.SUPABASE_URL.replace(/\/$/, '');
    const res = await fetch(`${base}/rest/v1/users`, {
      method: 'POST',
      headers: supabaseHeaders(),
      body: JSON.stringify({
        nombre: userRow.nombre,
        apellidos: userRow.apellidos,
        email: userRow.email,
        telefono: userRow.telefono,
        auth_provider: userRow.auth_provider || 'email',
        is_premium: Boolean(userRow.is_premium),
        preguntas_gratis_usadas: Number(userRow.preguntas_gratis_usadas || 0)
      })
    });
    return res.ok;
  } catch (err) {
    console.warn('⚠️  Aviso sincronizando usuario en la nube:', err.message);
    return false;
  }
}

async function restoreUsersFromCloud(db) {
  if (!isCloudSyncEnabled()) return 0;
  try {
    const base = process.env.SUPABASE_URL.replace(/\/$/, '');
    const res = await fetch(`${base}/rest/v1/users?select=*`, {
      headers: supabaseHeaders()
    });
    if (!res.ok) return 0;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return 0;

    const upsert = db.prepare(`
      INSERT INTO users (nombre, apellidos, email, telefono, auth_provider, is_premium, preguntas_gratis_usadas)
      VALUES (@nombre, @apellidos, @email, @telefono, @auth_provider, @is_premium, @preguntas_gratis_usadas)
      ON CONFLICT(email) DO UPDATE SET
        nombre = excluded.nombre,
        apellidos = excluded.apellidos,
        telefono = excluded.telefono,
        auth_provider = excluded.auth_provider,
        is_premium = MAX(users.is_premium, excluded.is_premium),
        preguntas_gratis_usadas = MAX(users.preguntas_gratis_usadas, excluded.preguntas_gratis_usadas)
    `);

    db.transaction((list) => {
      for (const u of list) {
        if (!u.email) continue;
        upsert.run({
          nombre: u.nombre || '',
          apellidos: u.apellidos || '',
          email: String(u.email).toLowerCase(),
          telefono: u.telefono || '',
          auth_provider: u.auth_provider || 'email',
          is_premium: u.is_premium ? 1 : 0,
          preguntas_gratis_usadas: Number(u.preguntas_gratis_usadas || 0)
        });
      }
    })(rows);

    console.log(`☁️  Persistencia nube restaurada: ${rows.length} cuenta(s) sincronizadas.`);
    return rows.length;
  } catch (err) {
    console.warn('⚠️  No se pudieron restaurar usuarios desde la nube:', err.message);
    return 0;
  }
}

module.exports = {
  isCloudSyncEnabled,
  syncUserToCloud,
  restoreUsersFromCloud
};
