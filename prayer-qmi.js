const QMI_SCHEDULE_URL = "./data/schedule.json";
const ALLOWED_REGIONS = ["baku", "sumqayit"];
const REGION_LABELS = { baku: "Bakı", sumqayit: "Sumqayıt" };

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
  const total = (h * 60 + m + delta + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export async function loadQmiPrayerTimes(regionKey = "sumqayit", date = new Date()) {
  try {
    const res = await fetch(QMI_SCHEDULE_URL, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, region: regionKey, source: `http_${res.status}`, timings: null };
    }

    const cfg = await res.json();
    const fallbackRegion = ALLOWED_REGIONS.includes(cfg?.defaultRegion) ? cfg.defaultRegion : "sumqayit";
    const activeRegion = ALLOWED_REGIONS.includes(regionKey) ? regionKey : fallbackRegion;
    const regionCfg = cfg?.regions?.[activeRegion];
    const label = regionCfg?.label || REGION_LABELS[activeRegion] || activeRegion;

    if (!regionCfg) {
      return { ok: false, region: activeRegion, label, source: "missing", timings: null };
    }

    const isoDate = getBakuIsoDate(date);
    const rawDay = regionCfg.days?.[isoDate] || null;
    const offsets = regionCfg.offsets || {};

    if (!rawDay) {
      return {
        ok: false,
        region: activeRegion,
        label,
        isoDate,
        source: "missing",
        timings: null
      };
    }

    return {
      ok: true,
      mode: "qmi_only",
      source: "qmi",
      sourceName: cfg.sourceName || "QMİ",
      region: activeRegion,
      label,
      isoDate,
      hijri: rawDay.hijri || "",
      timings: {
        imsak: rawDay.imsak || "",
        fajr: addMinutes(rawDay.fajr, Number(offsets.fajr || 0)),
        sunrise: addMinutes(rawDay.sunrise, Number(offsets.sunrise || 0)),
        dhuhr: addMinutes(rawDay.dhuhr, Number(offsets.dhuhr || 0)),
        asr: addMinutes(rawDay.asr, Number(offsets.asr || 0)),
        sunset: rawDay.sunset || "",
        maghrib: addMinutes(rawDay.maghrib, Number(offsets.maghrib || 0)),
        isha: addMinutes(rawDay.isha, Number(offsets.isha || 0)),
        midnight: rawDay.midnight || ""
      }
    };
  } catch {
    return { ok: false, region: regionKey, source: "network_error", timings: null };
  }
}
