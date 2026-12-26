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
  if (url.pathname.startsWith(BASE.pathname + 'music/') && /\.mp3$/i.test(url.pathname)) {
    event.respondWith(track(request));
    return;
  }
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // A mode or trial query changes client state, never the app shell version.
      if (request.mode === 'navigate' && url.pathname === BASE.pathname) {
        const shell = await cache.match(BASE.href);
        if (shell) return shell;
      }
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

// Only the requested recording is fetched. Answer byte seeks from its full cached response.
async function track(request) {
  const music = await caches.open('endless-trophy-music');
  let response = await music.match(request.url);
  if (!response) {
    response = await fetch(request.url);
    if (response.status !== 200) return response;
    try {
      await music.put(request.url, response.clone());
    } catch {}
  }
  const range = request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/i);
  if (!range) return response;
  const body = await response.blob(),
    start = Number(range[1]),
    end = Math.min(body.size - 1, range[2] ? Number(range[2]) : body.size - 1);
  if (start > end)
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + body.size } });
  return new Response(body.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + body.size,
    },
  });
}
