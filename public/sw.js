const CACHE = 'pulso-d6-v5';
const MAX_ENTRIES = 80;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './maskable-192.png',
  './maskable-512.png',
  './apple-touch-icon.png',
  './favicon-32.png',
];

/* Cache limitado: descarta os itens mais antigos acima do limite. */
async function trimCache(max) {
  try {
    const cache = await caches.open(CACHE);
    const reqs = await cache.keys();
    while (reqs.length > max) {
      const old = reqs.shift();
      if (old) await cache.delete(old);
    }
  } catch {
    /* ignora */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Um recurso que falhe (404, rede) não impede a instalação do service worker.
      await Promise.allSettled(
        SHELL.map((url) =>
          cache.add(url).catch(() => {
            /* sem este item no cache */
          })
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Rede primeiro: o app pega sempre a versão nova. Sem rede, usa o cache. */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/@vite') || url.pathname.startsWith('/src/') || url.pathname.startsWith('/node_modules/')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches
            .open(CACHE)
            .then((c) => c.put(req, copy))
            .then(() => trimCache(MAX_ENTRIES))
            .catch(() => {
              /* cache indisponível */
            });
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === 'navigate') {
          const shell = await caches.match('./index.html');
          if (shell) return shell;
        }
        return new Response('Sem conexão.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      })
  );
});
