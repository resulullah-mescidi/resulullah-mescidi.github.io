const CACHE_NAME = "resulullah-v2026-12-28-1";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./namaz-teqvim.html",
  "./teqvim.html",
  "./prayer-qmi.js",
  "./sw-register.js",
  "./manifest.json",
  "./data/schedule.json",
  "./data/announcements.json",
  "./azan-shia.mp3",
  "./azan-sunni.mp3"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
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

  // JSON və HTML fayllar üçün əvvəlcə şəbəkə, alınmasa keş (köhnə cədvəl ilişib qalmasın)
  if (url.pathname.endsWith(".json") || url.pathname.endsWith(".html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});
