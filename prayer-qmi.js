const REGION_MAP = {
  "bakı": "baku",
  "baki": "baku",
  "baku": "baku",
  "sumqayıt": "sumqayit",
  "sumqayit": "sumqayit"
};

let cachedSchedule = null;
let pendingRequest = null;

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

  const candidates = ["./data/schedule.json", "./schedule.json"];

  pendingRequest = (async () => {
    for (const url of candidates) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        const json = await res.json();
        if (json && (json.baku || json.sumqayit)) {
          cachedSchedule = json;
          return json;
        }
      } catch (_) {
        // Növbəti ehtiyat yola keç
      }
    }
    throw new Error("schedule.json tapılmadı və ya formatı uyğun deyil");
  })();

  try {
    return await pendingRequest;
  } finally {
    pendingRequest = null;
  }
}

export async function loadQmiPrayerTimes(region, dateInput) {
  const data = await fetchScheduleOnce();
  const regionKey = normalizeRegion(region);
  const bucket = data[regionKey];
  if (!bucket || typeof bucket !== "object") return null;

  const isoDate = toBakuIsoDate(dateInput);
  if (bucket[isoDate]) return bucket[isoDate];

  const mmdd = isoDate.slice(5); // MM-DD
  const fallbackKey = Object.keys(bucket).find((k) => k.endsWith("-" + mmdd));
  return fallbackKey ? bucket[fallbackKey] : null;
}
