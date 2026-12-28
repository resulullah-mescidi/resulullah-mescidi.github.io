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

function pickTimings(dayObj) {
  return {
    imsak: dayObj.imsak || "",
    fajr: dayObj.fajr || "",
    sunrise: dayObj.sunrise || "",
    dhuhr: dayObj.dhuhr || "",
    asr: dayObj.asr || "",
    sunset: dayObj.sunset || "",
    maghrib: dayObj.maghrib || "",
    isha: dayObj.isha || "",
    midnight: dayObj.midnight || ""
  };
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
    const mmdd = isoDate.slice(5);
    const ownDays = regionCfg.days || {};

    // 1. Dəqiq cədvəl (ofsetsiz)
    if (ownDays[isoDate]) {
      const rawDay = ownDays[isoDate];
      return {
        ok: true,
        mode: activeRegion === "sumqayit" ? "exact_schedule" : "qmi_only",
        source: activeRegion === "sumqayit" ? "sumqayit_official" : "qmi",
        sourceName: cfg.sourceName || "QMİ",
        region: activeRegion,
        label,
        isoDate,
        hijri: rawDay.hijri || "",
        hijriOffset: Number(cfg.hijriOffset) || 0,
        timings: pickTimings(rawDay)
      };
    }

    // 2. Öz bölgəsinin illik MM-DD ehtiyatı (ofsetsiz)
    const ownMatchKey = Object.keys(ownDays).find(k => k.endsWith(`-${mmdd}`));
    if (ownMatchKey) {
      const rawDay = ownDays[ownMatchKey];
      return {
        ok: true,
        mode: "exact_schedule_fallback",
        source: "qmi_mmdd_fallback",
        sourceName: cfg.sourceName || "QMİ",
        region: activeRegion,
        label,
        isoDate,
        hijri: rawDay.hijri || "",
        hijriOffset: Number(cfg.hijriOffset) || 0,
        timings: pickTimings(rawDay)
      };
    }

    // 3. Sumqayıt üçün Bakı + ofset ehtiyatı (yalnız days boş/natamam olduqda)
    const bakuDays = regions.baku?.days || {};
    const bakuDay = bakuDays[isoDate] || bakuDays[Object.keys(bakuDays).find(k => k.endsWith(`-${mmdd}`)) || ""];
    if (activeRegion === "sumqayit" && bakuDay) {
      const offsets = {
        ...DEFAULT_SUMQAYIT_OFFSETS,
        ...(regions.baku?.offsets || {}),
        ...(regionCfg.offsets || {})
      };
      return {
        ok: true,
        mode: "offset_fallback",
        source: "qmi_baku_offset",
        sourceName: cfg.sourceName || "QMİ",
        region: activeRegion,
        label,
        isoDate,
        hijri: bakuDay.hijri || "",
        hijriOffset: Number(cfg.hijriOffset) || 0,
        timings: applyOffsets(bakuDay, offsets)
      };
    }

    return { ok: false, region: activeRegion, label, isoDate, source: "missing", timings: null };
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
```[cite: 1]

### Yerləşdirmədən sonra sürətli yoxlama
* Faylı yadda saxlayıb `sw.js`-də `CACHE_NAME` versiyasını artırın.
* Brauzer DevTools Console-da bu yoxlamanı işlədin (module kimi import edən səhifədə):
  `import("./prayer-qmi.js").then(m => m.loadQmiPrayerTimes("sumqayit", new Date("2027-01-01T12:00:00+04:00")).then(console.log))`
* `source: "sumqayit_official"`, `mode: "exact_schedule"` və `timings.fajr === "06:38"` çıxırsa, düzəliş tam işləyir[cite: 1, 2].
