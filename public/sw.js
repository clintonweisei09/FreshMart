const CACHE_NAME = 'freshmart-pos-shell-v3';
const APP_SHELL = [
  './',
  './index.html',
  './smartshop.bundle.js?v=3',
  './manifest.json',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(APP_SHELL.map((url) => cache.add(url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache authenticated API calls or signed receipt PDFs (works at root or subpath)
  if (/(^|\/)(api|r)\//.test(url.pathname)) {
    event.respondWith(
      fetch(req).catch(() =>
        new Response(JSON.stringify({ success: false, offline: true, error: 'Device is offline. Queued locally.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  // Network-first for HTML and JS bundles so updates appear immediately and HTML 404 pages are never cached as JS
  const isJs = url.pathname.endsWith('.js');
  const isHtml = req.mode === 'navigate' || url.pathname.endsWith('.html');
  if (isHtml || isJs) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const ct = (res.headers.get('content-type') || '').toLowerCase();
            const validType = isJs ? (ct.includes('javascript') || ct.includes('ecmascript')) : true;
            if (validType) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => {
            if (hit) return hit;
            if (isHtml) return caches.match('./index.html').then((h) => h || caches.match('./'));
            return new Response('', { status: 503, statusText: 'Offline' });
          })
        )
    );
    return;
  }

  // Cache-first for static icons/images/manifest
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
