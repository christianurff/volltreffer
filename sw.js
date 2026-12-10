// Service Worker: Netzwerk zuerst, Cache als Rückfall – so kommen Updates sofort an
// und das Spiel läuft trotzdem offline.
const CACHE = 'volltreffer-v8';
const FILES = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './js/main.js',
  './js/util.js',
  './js/themes.js',
  './js/scene.js',
  './js/render.js',
  './js/audio.js',
  './js/mathmode.js',
  './js/flat.js',
  './js/flatthemes.js',
  './js/journey.js',
  './js/archer.js',
  './js/outfits.js',
  './js/boats.js',
  './js/vacation.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
