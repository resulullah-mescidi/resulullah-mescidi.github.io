const REGION_MAP = {
  "bakı": "baku",
  "baki": "baku",
  "baku": "baku",
  "sumqayıt": "sumqayit",
  "sumqayit": "sumqayit"
};

let cachedSchedule = null;
let pendingRequest = null;
let lastFailedAt = 0;

function normalizeRegion(region) {
  const key = String(region || "").trim().toLowerCase();
  return REGION_MAP[key] || key;
}

function toBakuIsoDate(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput || "").slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

async function fetchScheduleOnce() {
  if (cachedSchedule) return cachedSchedule;
  if (pendingRequest) return pendingRequest;

  // Uğursuz cəhddən sonra 10 saniyə ərzində spam 404 atmasın
  if (Date.now() - lastFailedAt < 10000) {
    return null;
  }

  const urls = [
    new URL("./data/schedule.json", import.meta.url).href,
    new URL("../data/schedule.json", import.meta.url).href,
    "https://resulullah-mescidi.github.io/data/schedule.json"
  ];

  pendingRequest = (async () => {
    for (const url of [...new Set(urls)]) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        const json = await res.json();
        const root = json && json.regions ? json.regions : json;
        if (root && (root.baku || root.sumqayit)) {
          cachedSchedule = root;
          return root;
        }
      } catch (_) {
        // Növbəti yola keç
      }
    }
    lastFailedAt = Date.now();
    return null;
  })();

  try {
    return await pendingRequest;
  } finally {
    pendingRequest = null;
  }
}

export async function loadQmiPrayerTimes(region, dateInput) {
  const data = await fetchScheduleOnce();
  if (!data) return null;

  const regionKey = normalizeRegion(region);
  const bucket = data[regionKey];
  if (!bucket || typeof bucket !== "object") return null;

  const isoDate = toBakuIsoDate(dateInput);
  if (bucket[isoDate]) return bucket[isoDate];

  const mmdd = isoDate.slice(5);
  const fallbackKey = Object.keys(bucket).find((k) => k.endsWith("-" + mmdd));
  return fallbackKey ? bucket[fallbackKey] : null;
}
