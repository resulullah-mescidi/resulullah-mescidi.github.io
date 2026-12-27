const CACHE_NAME = "resulullah-maarif-v27";
const AUDIO_CACHE_NAME = "resulullah-audio-v1";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./elanlar.html",
  "./meclisler.html",
  "./namaz-teqvim.html",
  "./quran.html",
  "./tecvid.html",
  "./teqvim.html",
  "./xetm.html",
  "./xutbe.html",
  "./maarif.html",
  "./offline.html",
  "./manifest.json",
  "./sw-register.js",
  "./prayer-qmi.js",
  "./data/schedule.json",
  "./apple-touch-icon.png",
  "./android-chrome-192x192.png",
  "./android-chrome-512x512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of STATIC_ASSETS) {
        try {
          const req = new Request(asset, { cache: "reload" });
          const res = await fetch(req);
          if (res && res.ok) {
            await cache.put(asset, res);
          }
        } catch {
          // Mövcud olmayan və ya müvəqqəti əlçatmaz fayl quraşdırmanı dayandırmasın
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  const keepCaches = new Set([CACHE_NAME, AUDIO_CACHE_NAME]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !keepCaches.has(key))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Səs faylları: əvvəl şəbəkə, alınmasa ayrı audio keşindən oxu
  if (url.pathname.endsWith(".mp3") || url.pathname.endsWith(".wav") || url.pathname.endsWith(".ogg")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(AUDIO_CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // Firebase RTDB/Auth və xarici CDN sorğularına qarışma
  if (url.origin !== self.location.origin) return;

  // JSON məlumatları: əvvəl şəbəkə (no-store), alınmasa keşdən götür
  if (url.pathname.endsWith(".json")) {
    event.respondWith(
      fetch(new Request(req, { cache: "no-store" }))
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(url.pathname, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // HTML və naviqasiya: əvvəl şəbəkə (no-store), alınmasa keşdən götür
  if (req.mode === "navigate" || url.pathname.endsWith(".html")) {
    event.respondWith(
      fetch(new Request(req, { cache: "no-store" }))
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          return (
            (await caches.match(req, { ignoreSearch: true })) ||
            (await caches.match("./offline.html")) ||
            (await caches.match("./index.html"))
          );
        })
    );
    return;
  }

  // Digər eyni-mənşəli statik resurslar: cache-first + arxa planda yeniləmə
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
