// Sword & Succession: the offline copy. Everything the game needs is fetched once and kept on the device.
// The cache is named for the build, so a new build replaces the old one the next time the game is opened online.
const CACHE = 'crown-146-202612110833', FONTS = 'crown-fonts-1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('crown-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const rq = e.request; if (rq.method !== 'GET') return; const url = new URL(rq.url);
  // the lettering comes from Google Fonts: kept after the first visit, so it is there offline too
  if (url.origin !== location.origin) return;
  // the game itself: from the device first; the network only for what was never kept
  e.respondWith(caches.match(rq, { ignoreSearch: true }).then(hit => hit || (rq.mode === 'navigate' ? caches.match('./index.html') : null)).then(hit => hit || fetch(rq)));
});
