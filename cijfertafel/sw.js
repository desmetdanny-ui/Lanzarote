const NAAM = 'cijfertafel-v2';
const BESTANDEN = ['./', 'index.html', 'spel.js', 'jsqr.js', 'qrcode.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAAM).then(c => c.addAll(BESTANDEN.map(u => new Request(u, {cache:'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('cijfertafel-') && n !== NAAM).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if(e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAAM).then(c => c.match(e.request, {ignoreSearch:true})).then(r => r || fetch(e.request))); });
