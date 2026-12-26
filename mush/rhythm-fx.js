// MUSH Trail Rhythm FX (Wave 10): the first ES module pulled out of index.html.
// Pure presentation math for the Trail Rhythm HUD flow meter, the camera FOV
// target and the pooled snow-spray burst size. No DOM, no Three.js, no clock.
// Every function returns a number or writes into a caller-owned object, so a
// frame that calls them allocates nothing.
//
// Browser: <script type="module" src="rhythm-fx.js"> publishes window.MushRhythmFx
// (module scripts run before DOMContentLoaded; the game reads it per frame and
// keeps its old inline math as a fallback). Node tests import it directly.

export const LEVEL_NAMES = Object.freeze(["", "Warm", "Flow", "Rush"]);
export const DECAY = 5.5;

function clamp01(x) {
  x = Number(x);
  if (!(x > 0)) return 0;
  return x > 1 ? 1 : x;
}

// Live decay fill of the meter, 0..1 (1 right after a link, 0 when the chain dies).
export function meterFill(timer, decay) {
  const d = decay > 0 ? decay : DECAY;
  return clamp01((Number(timer) || 0) / d);
}

// Visual state of the #rhythm badge. Writes into `out` (reused by the caller).
// level 0 or not alive => hidden.
export function badgeView(level, count, timer, alive, out) {
  out = out || { show: false, level: 0, tier: "", count: 0, label: "", fill: 0, transform: "scaleX(0)" };
  const lv = Math.max(0, Math.min(3, Math.floor(Number(level) || 0)));
  const c = Math.max(0, Math.floor(Number(count) || 0));
  const fill = lv > 0 ? meterFill(timer) : 0;
  out.show = lv > 0 && !!alive;
  out.level = lv;
  out.tier = LEVEL_NAMES[lv];
  out.count = c;
  out.label = lv > 0 ? LEVEL_NAMES[lv] + " \u00d7" + c : "";
  out.fill = fill;
  out.transform = "scaleX(" + fill.toFixed(3) + ")";
  return out;
}

// Camera FOV in degrees: base plus the rhythm boost (already 0 with motion off).
export function fovTarget(baseFov, boost) {
  const b = Number(boost);
  return Number(baseFov) + (b > 0 ? b : 0);
}

// How many pooled particles one snow-spray burst kicks (10..24 of the 48 pool).
export function sprayBurstCount(strength) {
  return Math.round(10 + 14 * clamp01(strength));
}

const api = Object.freeze({ LEVEL_NAMES, DECAY, meterFill, badgeView, fovTarget, sprayBurstCount, module: true });
if (typeof window !== "undefined") {
  window.MushRhythmFx = api;
  window.__mushRhythmFxLoaded = true;
}
