// Offline shell. Bump CACHE_VERSION on every release and list every file the app needs offline.
// shortcut: cache-first for the shell, so a new release shows only after the user taps Restart; fine for personal apps.
// Files in data/ are network-first so new data shows on the next open, with the last copy as the offline fallback.
const CACHE_VERSION = 'v10';
const CACHE = 'shell-' + CACHE_VERSION;
const PRECACHE = [
  './', 'index.html', 'shell.js', 'registry.json', 'manifest.webmanifest',
  'styles/tokens.css', 'styles/components.css', 'styles/map.css',
  'core/store.js', 'core/backup.js', 'core/form.js',
  'modules/map/home.js', 'modules/map/module.js', 'modules/map/common.js', 'modules/map/art.js', 'fonts/Figtree.ttf', 'modules/map/streak.js', 'modules/map/layout.js', 'modules/map/panzoom.js',
  'data/map.json', 'data/cards.json', 'modules/map/memory.js', 'modules/map/deck.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE))); });

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// The page sends this when the user taps Restart on the update banner.
self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).pathname.includes('/data/')) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
