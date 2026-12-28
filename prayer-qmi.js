const QMI_SCHEDULE_URL = "./data/schedule.json";
const ALLOWED_REGIONS = ["baku", "sumqayit"];
const REGION_LABELS = { baku: "Bakı", sumqayit: "Sumqayıt" };
const DEFAULT_SUMQAYIT_OFFSETS = {
  imsak: 1,
  fajr: 1,
  sunrise: 1,
  dhuhr: 1,
  asr: 0,
  sunset: 1,
  maghrib: 1,
  isha: 1,
  midnight: 1
};

function normalizeRegion(regionKey) {
  const raw = String(regionKey || "").trim().toLowerCase();
  if (raw === "baki" || raw === "baku") return "baku";
  if (raw === "sumqayit") return "sumqayit";
  return "sumqayit";
}

function getBakuIsoDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function addMinutes(hhmm, delta) {
  if (!hhmm) return "";
  const [h, m] = String(hhmm).split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const total = (h * 60 + m + Number(delta || 0) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function applyOffsets(dayObj, offsets = {}) {
  return {
    imsak: addMinutes(dayObj.imsak, offsets.imsak ?? 0),
    fajr: addMinutes(dayObj.fajr, offsets.fajr ?? 0),
    sunrise: addMinutes(dayObj.sunrise, offsets.sunrise ?? 0),
    dhuhr: addMinutes(dayObj.dhuhr, offsets.dhuhr ?? 0),
    asr: addMinutes(dayObj.asr, offsets.asr ?? 0),
    sunset: addMinutes(dayObj.sunset, offsets.sunset ?? 0),
    maghrib: addMinutes(dayObj.maghrib, offsets.maghrib ?? 0),
    isha: addMinutes(dayObj.isha, offsets.isha ?? 0),
    midnight: addMinutes(dayObj.midnight, offsets.midnight ?? 0)
  };
}

export async function loadQmiPrayerTimes(regionKey = "sumqayit", date = new Date()) {
  const requestedRegion = normalizeRegion(regionKey);

  try {
    const res = await fetch(QMI_SCHEDULE_URL, { cache: "no-store" });
    if (!res.ok) {
      return {
        ok: false,
        region: requestedRegion,
        label: REGION_LABELS[requestedRegion],
        source: `http_${res.status}`,
        timings: null
      };
    }

    const cfg = await res.json();
    const fallbackRegion = ALLOWED_REGIONS.includes(cfg?.defaultRegion) ? cfg.defaultRegion : "sumqayit";
    const activeRegion = ALLOWED_REGIONS.includes(requestedRegion) ? requestedRegion : fallbackRegion;
    const regions = cfg?.regions || {};
    const regionCfg = regions[activeRegion] || regions.baku;
    const label = REGION_LABELS[activeRegion] || regionCfg?.label || activeRegion;

    if (!regionCfg) {
      return { ok: false, region: activeRegion, label, source: "missing", timings: null };
    }

    const isoDate = getBakuIsoDate(date);
    let rawDay = regionCfg.days?.[isoDate] || null;
    let offsets = regionCfg.offsets || {};
    let source = "qmi";

    if (!rawDay && activeRegion === "sumqayit" && regions.baku?.days?.[isoDate]) {
      rawDay = regions.baku.days[isoDate];
      offsets = {
        ...DEFAULT_SUMQAYIT_OFFSETS,
        ...(regions.baku.offsets || {}),
        ...(regionCfg.offsets || {})
      };
      source = "qmi_baku_offset";
    }

    if (!rawDay) {
      const mmdd = isoDate.slice(5);
      const pool = regionCfg.days || regions.baku?.days || {};
      const matchKey = Object.keys(pool).find(k => k.endsWith(`-${mmdd}`));
      if (matchKey) {
        rawDay = pool[matchKey];
        source = "qmi_mmdd_fallback";
      }
    }

    if (!rawDay) {
      return { ok: false, region: activeRegion, label, isoDate, source: "missing", timings: null };
    }

    return {
      ok: true,
      mode: "qmi_only",
      source,
      sourceName: cfg.sourceName || "QMİ",
      region: activeRegion,
      label,
      isoDate,
      hijri: rawDay.hijri || "",
      hijriOffset: Number(cfg.hijriOffset) || 0,
      timings: applyOffsets(rawDay, offsets)
    };
  } catch {
    return {
      ok: false,
      region: requestedRegion,
      label: REGION_LABELS[requestedRegion],
      source: "network_error",
      timings: null
    };
  }
}
