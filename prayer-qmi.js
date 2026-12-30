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

const HIJRI_MONTH_MAP = {
  "məhərrəm": 1,
  "səfər": 2,
  "rəbiüləvvəl": 3,
  "rəbiülaxır": 4,
  "cəmadiyüləvvəl": 5,
  "cəmadiyülaxır": 6,
  "cəmadiyüs-sani": 6,
  "rəcəb": 7,
  "şaban": 8,
  "ramazan": 9,
  "şəvval": 10,
  "zilqədə": 11,
  "zilhiccə": 12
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
    regions: candidate,
    specialDays: json.specialDays || json.meta?.specialDays || null,
    raw: json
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

function normalizeEventList(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((v) => String(v || "").trim()).filter(Boolean);
  if (typeof val === "string") return val.split(/[;|]/).map((s) => s.trim()).filter(Boolean);
  return [];
}

function parseHijriMd(hijriText) {
  if (!hijriText || typeof hijriText !== "string") return "";
  const parts = hijriText.trim().split(/\s+/);
  const day = Number(parts[0]);
  if (!Number.isFinite(day) || day < 1 || day > 30) return "";
  const monthName = parts.slice(1, -1).join(" ").toLowerCase();
  const month = HIJRI_MONTH_MAP[monthName];
  if (!month) return "";
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function pickEventsFromMap(mapObj, isoDate, mmdd, hMd) {
  if (!mapObj || typeof mapObj !== "object") return [];
  return [
    ...normalizeEventList(mapObj[isoDate]),
    ...normalizeEventList(mapObj[mmdd]),
    ...(hMd ? normalizeEventList(mapObj[hMd]) : [])
  ];
}

export function clearQmiScheduleCache() {
  cachedSchedule = null;
  pendingRequest = null;
  lastFailedAt = 0;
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

export async function loadQmiSpecialDays(region, dateInput, hijriText = "") {
  const payload = await fetchScheduleOnce();
  const isoDate = toBakuIsoDate(dateInput);
  const mmdd = isoDate.slice(5);
  const regionKey = normalizeRegion(region);

  const dayPrayer = await loadQmiPrayerTimes(regionKey, dateInput).catch(() => null);
  const effectiveHijri = hijriText || dayPrayer?.hijri || "";
  const hMd = parseHijriMd(effectiveHijri);

  let dayGreg = [];
  let dayHijri = [];
  if (payload) {
    const bucket = resolveRegionDaysBucket(payload.regions?.[regionKey]);
    const entry = bucket?.[isoDate] || bucket?.[mmdd];
    if (entry && typeof entry === "object") {
      dayGreg = [
        ...normalizeEventList(entry.events),
        ...normalizeEventList(entry.holidays),
        ...normalizeEventList(entry.occasion),
        ...normalizeEventList(entry.holiday)
      ];
      dayHijri = normalizeEventList(entry.hijriEvents || entry.hijriOccasion);
    }
  }

  const special = payload?.raw?.specialDays || payload?.specialDays || null;
  const schedGreg = pickEventsFromMap(special?.gregorian, isoDate, mmdd, "");
  const schedHijri = pickEventsFromMap(special?.hijri, isoDate, mmdd, hMd);

  let fileGreg = [];
  let fileHijri = [];
  let usedFile = false;

  if (!dayGreg.length && !dayHijri.length && !schedGreg.length && !schedHijri.length) {
    const qmiUrls = [
      new URL("./data/qmi-special-days.json", import.meta.url).href,
      new URL("../data/qmi-special-days.json", import.meta.url).href
    ];
    for (const url of [...new Set(qmiUrls)]) {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) continue;
        const data = await res.json();
        if (data && typeof data === "object") {
          fileGreg = pickEventsFromMap(data.gregorian, isoDate, mmdd, "");
          fileHijri = pickEventsFromMap(data.hijri, isoDate, mmdd, hMd);
          usedFile = true;
          break;
        }
      } catch (_) {}
    }
  }

  const gregorian = [...new Set([...dayGreg, ...schedGreg, ...fileGreg])];
  const hijri = [...new Set([...dayHijri, ...schedHijri, ...fileHijri])];

  return {
    ok: true,
    source: usedFile ? "data/qmi-special-days.json" : "data/schedule.json",
    gregorian,
    hijri
  };
}
