const CACHE_NAME = "resulullah-maarif-v25";
const AUDIO_CACHE_NAME = "resulullah-audio-v1";
const OFFLINE_PAGE = "./offline.html";

const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./offline.html",
  "./elanlar.html",
  "./meclisler.html",
  "./namaz-teqvim.html",
  "./quran.html",
  "./teqvim.html",
  "./xetm.html",
  "./xutbe.html",
  "./maarif.html",
  "./manifest.json",
  "./favicon-16x16.png",
  "./favicon-32x32.png",
  "./apple-touch-icon.png",
  "./android-chrome-192x192.png",
  "./android-chrome-512x512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const asset of STATIC_ASSETS) {
        try {
          const res = await fetch(new Request(asset, { cache: "reload" }));
          if (res && res.ok) {
            await cache.put(asset, res);
          }
        } catch {
          // Mövcud olmayan fayl digərlərinin keşlənməsini bloklamasın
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
        keys.filter((key) => !keepCaches.has(key)).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Audio faylları: əvvəl şəbəkə, alınmasa ayrı audio keşindən oxu
  if (/\.(mp3|wav|ogg)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(AUDIO_CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Firebase / xarici sorğulara müdaxilə etmə (səhifədəki localStorage keşləri işləyəcək)
  if (url.origin !== self.location.origin) return;

  // HTML naviqasiya: network-first, alınmasa keş, o da yoxdursa offline.html
  if (req.mode === "navigate" || url.pathname.endsWith(".html")) {
    event.respondWith(
      fetch(new Request(req, { cache: "no-store" }))
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          return (
            (await caches.match(req)) ||
            (await caches.match("./index.html")) ||
            (await caches.match(OFFLINE_PAGE))
          );
        })
    );
    return;
  }

  // Digər eyni-mənşəli fayllar: stale-while-revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
