/* Shows offline.html when a page cannot be opened because there is no internet. Nothing else is stored, so the site is never out of date. */
const C = 'vakiliq-offline-1', KEEP = ['offline.html', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(KEEP)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => { const page = e.request.mode === 'navigate'; if (page || new URL(e.request.url).pathname.endsWith('/icons/icon-192.png')) e.respondWith(fetch(e.request).catch(() => caches.match(page ? 'offline.html' : 'icons/icon-192.png'))); });
