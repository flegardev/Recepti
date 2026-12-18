self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(urls.map((url) => new Request(url, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("nanas-recipes-") && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (
    req.method === "GET" &&
    req.destination === "image" &&
    photoBase &&
    req.url.startsWith(photoBase)
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open("nana-public-photos");
        const cached = await cache.match(req);
        if (cached) return cached;
        const response = await fetch(req.url, {
          mode: "cors",
          credentials: "omit",
        });
        if (response.ok) await cache.put(req, response.clone()).catch(() => {});
        return response;
      })(),
    );
    return;
  }
  if (req.method !== "GET" || url.origin !== location.origin) return;
  const path = url.pathname.replace(/\/$/, "") || "/";
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req, { cache: "no-cache" }).catch(async () => {
        const cache = await caches.open(cacheName);
        return (await cache.match(path)) || cache.match("/");
      }),
    );
  } else if (urls.includes(path)) {
    event.respondWith(
      caches
        .open(cacheName)
        .then(async (cache) => (await cache.match(path)) || fetch(req)),
    );
  }
});
