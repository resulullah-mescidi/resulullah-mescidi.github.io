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
  if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }

  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput || "").slice(0, 10);

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

function extractScheduleRoot(json) {
  if (!json || typeof json !== "object") return null;
  const candidate = json.regions && typeof json.regions === "object" ? json.regions : json;
  if (candidate.baku || candidate.sumqayit) return candidate;
  return null;
}

async function fetchScheduleOnce() {
  if (cachedSchedule) return cachedSchedule;
  if (pendingRequest) return pendingRequest;

  // Uğursuz cəhddən sonra 10 saniyə ərzində təkrar sorğu spamını azaldır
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
        const root = extractScheduleRoot(json);
        if (root) {
          cachedSchedule = root;
          return root;
        }
      } catch (_) {
        // Növbəti ehtiyat yola keç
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

  const [y, m, d] = isoDate.split("-");
  const altKeys = [`${d}.${m}.${y}`, `${d}/${m}/${y}`, `${isoDate}T00:00:00`];
  for (const key of altKeys) {
    if (bucket[key]) return bucket[key];
  }

  const mmdd = isoDate.slice(5);
  const fallbackKey = Object.keys(bucket).find((k) => k.endsWith("-" + mmdd));
  return fallbackKey ? bucket[fallbackKey] : null;
}
