// Macht die App offline startfähig. Bei jeder Änderung an app/ die Nummer erhöhen,
// sonst behalten installierte Geräte die alte Fassung.
const FASSUNG = 'pbsmart-5';
const DATEIEN = ['./', 'app.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'js/app.js', 'js/pbparser.js', 'js/ansicht.js', 'js/suche.js', 'js/format.js', 'js/bilder.js', 'js/speicher.js', 'js/count.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(FASSUNG)
    .then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('pbsmart-') && k !== FASSUNG).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(FASSUNG);
    const da = await c.match(e.request.mode === 'navigate' ? './' : e.request);
    return da || fetch(e.request);
  })());
});
