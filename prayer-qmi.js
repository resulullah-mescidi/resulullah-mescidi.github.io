const REGION_MAP = {
  "bakı": "baku",
  "baki": "baku",
  "baku": "baku",
  "sumqayıt": "sumqayit",
  "sumqayit": "sumqayit"
};

const REGION_LABELS = {
  baku: "Bakı",
  sumqayit: "Sumqayıt"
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

  const offsetMode = json.offsetMode || "raw";
  const candidate = json.regions && typeof json.regions === "object" ? json.regions : json;

  if (!candidate.baku && !candidate.sumqayit) return null;

  return {
    offsetMode,
    regions: candidate
  };
}

function resolveRegionDaysBucket(regionEntry) {
  if (!regionEntry || typeof regionEntry !== "object") return null;
  if (regionEntry.days && typeof regionEntry.days === "object") {
    return regionEntry.days;
  }
  return regionEntry;
}

function shiftHhMm(timeStr, deltaMinutes) {
  if (typeof timeStr !== "string" || !/^\d{2}:\d{2}$/.test(timeStr) || !deltaMinutes) {
    return timeStr;
  }
  const [hh, mm] = timeStr.split(":").map(Number);
  const total = (((hh * 60 + mm + deltaMinutes) % 1440) + 1440) % 1440;
  const nh = String(Math.floor(total / 60)).padStart(2, "0");
  const nm = String(total % 60).padStart(2, "0");
  return `${nh}:${nm}`;
}

function applyOffsetsIfNeeded(entry, regionEntry, offsetMode) {
  if (!entry || typeof entry !== "object") return entry;
  if (offsetMode === "prebaked") return entry;

  const offsets = regionEntry?.offsets;
  if (!offsets || typeof offsets !== "object") return entry;

  const result = { ...entry };
  for (const [key, delta] of Object.entries(offsets)) {
    if (typeof delta === "number" && delta !== 0 && typeof result[key] === "string") {
      result[key] = shiftHhMm(result[key], delta);
    }
  }
  return result;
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
          cachedSchedule = { ...root, sourceUrl: url };
          return cachedSchedule;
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
  const payload = await fetchScheduleOnce();
  if (!payload) return null;

  const regionKey = normalizeRegion(region);
  const regionEntry = payload.regions[regionKey];
  const bucket = resolveRegionDaysBucket(regionEntry);
  if (!bucket || typeof bucket !== "object") return null;

  const isoDate = toBakuIsoDate(dateInput);
  let rawEntry = bucket[isoDate];

  if (!rawEntry) {
    const [y, m, d] = isoDate.split("-");
    const altKeys = [`${d}.${m}.${y}`, `${d}/${m}/${y}`, `${isoDate}T00:00:00`];
    for (const key of altKeys) {
      if (bucket[key]) {
        rawEntry = bucket[key];
        break;
      }
    }
  }

  if (!rawEntry) {
    const mmdd = isoDate.slice(5);
    const fallbackKey = Object.keys(bucket).find((k) => k.endsWith("-" + mmdd));
    rawEntry = fallbackKey ? bucket[fallbackKey] : null;
  }

  if (!rawEntry) return null;

  const timings = applyOffsetsIfNeeded(rawEntry, regionEntry, payload.offsetMode);
  const label = regionEntry?.label || REGION_LABELS[regionKey] || regionKey;
  const hijri = timings?.hijri || rawEntry?.hijri || "";

  return {
    ok: true,
    region: regionKey,
    label,
    hijri,
    timings,
    source: "data/schedule.json",
    ...timings
  };
}
