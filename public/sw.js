const BASE = new URL('./', self.location.href);
const VERSION = '__BUILD_SHA__';
const PREFIX = 'endless-trophy-shell-';
const CACHE = `${PREFIX}${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const response = await fetch(new URL(`precache-manifest.json?v=${encodeURIComponent(VERSION)}`, BASE), {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`precache manifest request failed: ${response.status}`);
      const manifest = await response.json();
      if (manifest.version !== VERSION || !Array.isArray(manifest.assets) || !manifest.assets.length)
        throw new Error('incomplete app version manifest');
      const cache = await caches.open(CACHE);
      await cache.addAll(
        manifest.assets.map((path) => new Request(new URL(path, BASE), { cache: 'reload' })),
      );
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'ET_ACTIVATE_UPDATE') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const ours = names.filter((name) => name.startsWith(PREFIX));
      const keep = new Set(ours.slice(-2));
      await Promise.all(ours.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (url.pathname.endsWith('/precache-manifest.json')) return;
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(BASE.href))
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
        return response;
      } catch {
        if (request.mode === 'navigate')
          return (
            (await cache.match(BASE.href)) ||
            (await cache.match(new URL('index.html', BASE).href)) ||
            Response.error()
          );
        return (await cache.match(request)) || Response.error();
      }
    })(),
  );
});
