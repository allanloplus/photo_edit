// 離線快取（網路優先，離線時用快取）— 讓手機「加入主畫面」後沒網路也能用
const CACHE = 'allan-img-v2';
const FILES = ['./', 'index.html', 'css/style.css', 'js/mascots.js', 'js/core.js', 'js/filters.js', 'js/frames.js', 'js/editor.js', 'js/modes.js', 'js/collage.js', 'js/stamp.js', 'js/capture.js', 'assets/icon-192.png', 'assets/icon-512.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
