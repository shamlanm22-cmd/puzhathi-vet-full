/* Keeps only the open information pages and pictures. Accounts, bookings and staff pages are never stored. */
const CACHE = 'puzhathi-public-2026-1', OPEN = ['/', '/assets/style.css', '/assets/main.js', '/assets/hero.webp', '/assets/hero-m.webp', '/assets/anek-latin.woff2', '/assets/anek-ml.woff2', '/assets/icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(OPEN)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !(u.pathname === '/' || u.pathname.startsWith('/assets/'))) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});
