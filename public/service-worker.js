const APP_CACHE = 'ccse-studio-shell-v18';
const IMAGES_CACHE = 'ccse-studio-images-v3';
const API_CACHE = 'ccse-studio-api-v1';

const APP_SHELL_ASSETS = [
  '/',
  '/app',
  '/landing.html',
  '/partners.html',
  '/index.html',
  '/manifest.json',
  '/css/landing.css',
  '/css/styles.css',
  '/js/landing.js',
  '/js/partners.js',
  '/js/icons.js',
  '/js/offline-db.js',
  '/js/charts.js',
  '/js/studio-extras.js',
  '/js/app.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon.svg',
  '/icons/og-share.png'
];

async function cacheAllCcseImages() {
  try {
    const res = await fetch('/api/assets/images', { cache: 'no-store' });
    if (!res.ok) return 0;
    const data = await res.json();
    const urls = Array.isArray(data.images) ? data.images : [];
    if (urls.length === 0) return 0;
    const imgCache = await caches.open(IMAGES_CACHE);
    await Promise.all(
      urls.map((url) =>
        imgCache.add(url).catch(() => {
          /* Ignora fallos individuales */
        })
      )
    );
    return urls.length;
  } catch {
    return 0;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(APP_CACHE);
      await shell.addAll(APP_SHELL_ASSETS);
      await cacheAllCcseImages();
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([APP_CACHE, IMAGES_CACHE, API_CACHE]);
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !allowed.has(k)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CACHE_IMAGES') {
    event.waitUntil(
      cacheAllCcseImages().then((count) => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ cachedImages: count });
        }
      })
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Nunca cachear el panel CMS de administración, ni endpoints de auth/billing
  if (
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/api/admin') ||
    url.pathname.startsWith('/api/auth') ||
    url.pathname.startsWith('/api/billing')
  ) {
    return;
  }

  // 1. Recursos visuales educativos en public/images/ccse/ e iconos -> Cache-First (100% offline)
  if (url.pathname.startsWith('/images/ccse/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.open(IMAGES_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          // Actualización silenciosa en segundo plano cuando haya red
          fetch(request)
            .then((fresh) => {
              if (fresh && fresh.ok) cache.put(request, fresh.clone());
            })
            .catch(() => {});
          return cached;
        }
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          return new Response('Recurso visual no disponible offline', { status: 503 });
        }
      })
    );
    return;
  }

  // 2. Peticiones GET de la API -> Network-First con fallback a caché
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(JSON.stringify({ offline: true, error: 'Sin conexión' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      })
    );
    return;
  }

  // 3. Navegación HTML y App Shell -> Network-First con fallback a caché (actualizaciones inmediatas online, 100% offline)
  event.respondWith(
    caches.open(APP_CACHE).then(async (cache) => {
      try {
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok) {
          cache.put(request, networkRes.clone());
        }
        return networkRes;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return (await cache.match('/index.html')) || new Response('CCSE Studio offline', { status: 200 });
        }
        return new Response('', { status: 503 });
      }
    })
  );
});

// ================= NOTIFICACIONES PUSH =================
self.addEventListener('push', (event) => {
  let payload = {
    title: 'CCSE Studio',
    body: 'Dedica 3 minutos hoy para mantener tu racha de preparación.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: '/app?launch=quick' }
  };

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/icons/icon-192.png',
      badge: payload.badge || '/icons/icon-192.png',
      tag: payload.tag || 'ccse-studio-reminder',
      renotify: true,
      vibrate: [120, 60, 120],
      data: payload.data || { url: '/app?launch=quick' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/app';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
