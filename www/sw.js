/* Service worker Keluarga Bertumbuh: aplikasi tetap bisa dibuka saat offline + notifikasi pengingat.
   Naikkan VERSION setiap kali file aplikasi diperbarui agar pengguna mendapat versi terbaru. */
const VERSION = 'kb-v10';
const FILES = ['./', './index.html', './config.js', './bacaan-data.js', './styles.css', './app.js', './lai-api.js', './family-features.js',
  './manifest.webmanifest', './icon.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/api/') || url.pathname.endsWith('/version.json')) return; // teks Alkitab selalu lewat jaringan (sesuai lisensi), tidak di-cache SW
  // Jaringan dulu (selalu terbaru), cadangan dari cache saat offline.
  e.respondWith(fetch(e.request)
    .then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
