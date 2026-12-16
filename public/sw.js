const CACHE = 'library-shell-v1';
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/library-mark.svg'];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/manus-storage/')) return;
  event.respondWith(fetch(request).then((response) => {
    if (response.ok && request.mode === 'navigate') {
      const copy = response.clone();
      void caches.open(CACHE).then((cache) => cache.put('/index.html', copy));
    }
    return response;
  }).catch(async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request)) || (await cache.match('/index.html')) || Response.error();
  }));
});
