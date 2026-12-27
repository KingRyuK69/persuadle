const CACHE = `persuadle-${new URL(location.href).searchParams.get("v")}`;
const KEPT = /^\/(assets|voices|art)\//;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  const clear = async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  };
  event.waitUntil(clear());
});

async function fromCacheFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.status === 200) await cache.put(request.url, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  const isPart = request.headers.has("range");
  if (request.method !== "GET" || origin !== location.origin || isPart || !KEPT.test(pathname)) return;
  event.respondWith(fromCacheFirst(request));
});

self.addEventListener("message", (event) => {
  const save = async () => {
    const cache = await caches.open(CACHE);
    for (const path of event.data) {
      if (await cache.match(new URL(path, location.origin).href)) continue;
      await cache.add(path).catch(() => {});
    }
  };
  event.waitUntil(save());
});
