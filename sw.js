const CACHE_NAME = "resulullah-v2026-12-29-5";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./namaz-teqvim.html",
  "./teqvim.html",
  "./prayer-qmi.js",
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
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isDynamic =
    url.pathname.endsWith(".json") ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js");

  if (isDynamic) {
    event.respondWith(
      fetch(new Request(req.url, { cache: "no-store" }))
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(url.pathname, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(url.pathname)) || (await caches.match(req));
        })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
