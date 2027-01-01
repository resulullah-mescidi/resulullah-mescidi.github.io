const CACHE_NAME = "resulullah-v2027-01-01-1";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./namaz-teqvim.html",
  "./teqvim.html",
  "./maarif.html",
  "./elanlar.html",
  "./offline.html",
  "./prayer-qmi.js",
  "./font-size.js",
  "./sw-register.js",
  "./manifest.json",
  "./data/schedule.json",
  "./data/announcements.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of CORE_ASSETS) {
        try {
          const req = new Request(asset, { cache: "no-store" });
          const res = await fetch(req);
          if (res.ok) {
            await cache.put(asset, res);
          }
        } catch {
          // Çatmayan fayl quraşdırmanı dayandırmasın
        }
      }
      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isHtml = req.mode === "navigate" || url.pathname.endsWith(".html");
  const isDynamic =
    url.pathname.endsWith(".json") ||
    isHtml ||
    url.pathname.endsWith(".js");

  if (isDynamic) {
    event.respondWith(
      fetch(new Request(req.url, { cache: "no-store" }))
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached =
            (await cache.match(req)) ||
            (await cache.match(url.pathname)) ||
            (await cache.match(new URL(url.pathname, self.location.origin).pathname));
          if (cached) return cached;
          if (isHtml) {
            return (await cache.match("./offline.html")) || Response.error();
          }
          return Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
