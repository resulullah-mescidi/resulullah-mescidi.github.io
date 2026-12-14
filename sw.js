const CACHE_NAME = "resulullah-maarif-v19";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./elanlar.html",
  "./meclisler.html",
  "./namaz-teqvim.html",
  "./quran.html",
  "./teqvim.html",
  "./xetm.html",
  "./xutbe.html",
  "./maarif.html",
  "./manifest.json",
  "./apple-touch-icon.png",
  "./android-chrome-192x192.png",
  "./android-chrome-512x512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of STATIC_ASSETS) {
        try {
          await cache.add(asset);
        } catch {
          // Hansısa fayl hələ yoxdursa və ya o an yüklənməsə belə qalan fayllar keşlənsin
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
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

  // Səs faylları: əvvəl şəbəkədən, internet kəsiləndə keşdən oxu
  if (url.pathname.endsWith(".mp3") || url.pathname.endsWith(".wav") || url.pathname.endsWith(".ogg")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Yalnız eyni mənşəli (same-origin) sorğuları idarə et
  if (url.origin !== self.location.origin) return;

  // HTML səhifələri üçün əvvəl şəbəkəni yoxla, alınmasa keşdən (yaxud index.html-dən) götür
  if (req.mode === "navigate" || url.pathname.endsWith(".html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(async () => {
          return (await caches.match(req)) || (await caches.match("./index.html"));
        })
    );
    return;
  }

  // Digər eyni-mənşəli fayllar: keşdə varsa onu ver, yoxdursa şəbəkədən çəkib keşə yaz
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((res) => {
          if (!res || res.status !== 200 || res.type !== "basic") {
            return res;
          }
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          return res;
        })
        .catch(() => cached);
    })
  );
});
