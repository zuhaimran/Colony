/* Always tries the network first, so updates show at once; falls back to the saved copy offline. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method != 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const k = r.clone();
          e.waitUntil(caches.open('colony').then((c) => c.put(e.request, k)));
        }
        return r;
      })
      .catch(() => caches.match(e.request)),
  );
});
