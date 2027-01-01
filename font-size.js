
(() => {
  const KEY = "resulullah_font_scale_v1";
  const MIN = 0.85;
  const MAX = 1.45;
  const STEP = 0.1;

  function clamp(v) {
    return Math.min(MAX, Math.max(MIN, Math.round(v * 100) / 100));
  }

  function applyScale(scale) {
    const s = clamp(scale);
    localStorage.setItem(KEY, String(s));
    document.documentElement.style.setProperty("--font-scale", String(s));
    document.documentElement.style.fontSize = `${Math.round(s * 100)}%`;
    const label = document.getElementById("fontScaleLabel");
    if (label) label.textContent = `${Math.round(s * 100)}%`;
  }

  function getScale() {
    const raw = parseFloat(localStorage.getItem(KEY) || "1");
    return Number.isFinite(raw) ? clamp(raw) : 1;
  }

  function mountControls() {
    if (document.getElementById("fontScaleBar")) return;
    const bar = document.createElement("div");
    bar.id = "fontScaleBar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Mətn ölçüsü");
    bar.style.cssText = [
      "position:fixed;right:12px;bottom:72px;z-index:50;",
      "display:inline-flex;align-items:center;gap:4px;",
      "padding:4px 6px;border-radius:12px;",
      "background:rgba(11,26,22,0.92);border:1px solid rgba(235,208,162,0.45);",
      "backdrop-filter:blur(10px);box-shadow:0 8px 20px rgba(0,0,0,0.35);"
    ].join("");

    const btnStyle = [
      "min-width:34px;height:32px;border-radius:9px;cursor:pointer;",
      "border:1px solid rgba(235,208,162,0.35);background:rgba(235,208,162,0.14);",
      "color:#ebd0a2;font-weight:800;font-size:0.92rem;"
    ].join("");

    const minus = document.createElement("button");
    minus.type = "button";
    minus.textContent = "A−";
    minus.title = "Yazını kiçilt";
    minus.style.cssText = btnStyle;
    minus.onclick = () => applyScale(getScale() - STEP);

    const label = document.createElement("span");
    label.id = "fontScaleLabel";
    label.style.cssText = "padding:0 5px;font-size:0.78rem;font-weight:700;color:#f3f7f5;min-width:42px;text-align:center;";

    const plus = document.createElement("button");
    plus.type = "button";
    plus.textContent = "A+";
    plus.title = "Yazını böyüt";
    plus.style.cssText = btnStyle;
    plus.onclick = () => applyScale(getScale() + STEP);

    bar.append(minus, label, plus);
    document.body.appendChild(bar);
  }

  document.addEventListener("DOMContentLoaded", () => {
    mountControls();
    applyScale(getScale());
  });
})();
