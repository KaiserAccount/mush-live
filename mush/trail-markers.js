// mush/trail-markers.js — Wave 11 ES module (visual only).
// 1. Shared procedural soft circular snow sprite (RGBA pixels, radial falloff)
//    used by every THREE.Points snow system: ambient snowfall, horizon snow
//    drift, and the Trail Rhythm snow-spray burst.
// 2. Pure helpers for the pooled side trail-marker speed cues (wrap, flow
//    accent, landmark clearance).
// No imports, no DOM access at load, no gameplay state. Node tests import it
// directly; the browser and the jsdom gates get window.MushTrailMarkers.

export const SNOW_SPRITE_SIZE = 64;

// Alpha 0..1 at distance d (in sprite pixels) from the centre of a sprite of
// the given size. Solid soft core, smoothstep falloff, exactly 0 at the edge
// so the square point quad never shows a corner.
export function snowSpriteAlpha(d, size) {
  const r = (Number(size) || SNOW_SPRITE_SIZE) / 2;
  const t = Number(d) / r;
  if (!(t > 0)) return 1;
  if (t >= 1) return 0;
  const core = 0.35;
  if (t <= core) return 1 - 0.15 * (t / core);
  const u = (t - core) / (1 - core);
  const s = u * u * (3 - 2 * u);
  return 0.85 * (1 - s);
}

// RGBA bytes for a size x size sprite. Pass an existing array to refill it.
export function snowSpritePixels(size, out) {
  size = Math.max(4, Math.floor(Number(size) || SNOW_SPRITE_SIZE));
  const n = size * size * 4;
  const px = out && out.length === n ? out : new Uint8Array(n);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - c, dy = y - c;
      const a = snowSpriteAlpha(Math.sqrt(dx * dx + dy * dy), size);
      const i = (y * size + x) * 4;
      px[i] = 255; px[i + 1] = 255; px[i + 2] = 255;
      px[i + 3] = Math.round(255 * a);
    }
  }
  return px;
}

// Build the one shared texture. Prefers a canvas radial gradient; falls back
// to a DataTexture of the same radial pixels when no 2D canvas is available.
export function makeSnowSpriteTexture(THREE, size) {
  if (!THREE) return null;
  size = Math.max(4, Math.floor(Number(size) || SNOW_SPRITE_SIZE));
  let tex = null;
  try {
    if (typeof document !== "undefined" && typeof THREE.CanvasTexture === "function") {
      const c = document.createElement("canvas");
      c.width = size; c.height = size;
      const g = c.getContext && c.getContext("2d");
      if (g && typeof g.createRadialGradient === "function") {
        const r = size / 2;
        const grad = g.createRadialGradient(r, r, 0, r, r, r);
        if (grad && typeof grad.addColorStop === "function") {
          for (let k = 0; k <= 10; k++) {
            const t = k / 10;
            grad.addColorStop(t, "rgba(255,255,255," + snowSpriteAlpha(t * r, size).toFixed(3) + ")");
          }
          g.clearRect(0, 0, size, size);
          g.fillStyle = grad;
          g.fillRect(0, 0, size, size);
          tex = new THREE.CanvasTexture(c);
          tex.userData = Object.assign(tex.userData || {}, { mushSnowSprite: "canvas" });
        }
      }
    }
  } catch (e) { tex = null; }
  if (!tex && typeof THREE.DataTexture === "function") {
    tex = new THREE.DataTexture(snowSpritePixels(size), size, size);
    tex.userData = Object.assign(tex.userData || {}, { mushSnowSprite: "data" });
  }
  if (!tex) return null;
  if (THREE.LinearFilter !== undefined) { tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; }
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Attach the shared sprite to a PointsMaterial: soft round flakes, no square
// edges, no depth writes (flakes never punch holes in each other).
export function applySnowSprite(material, texture) {
  if (!material || !texture) return false;
  material.map = texture;
  material.transparent = true;
  material.depthWrite = false;
  material.alphaTest = 0.01;
  material.needsUpdate = true;
  return true;
}

// ---- Side trail-marker speed cues ----
export const MARKER_SIDE_X = 3.3;     // |x| >= 3.0: outside the sled lanes
export const MARKER_INNER_MIN = 3.0;
export const MARKER_SPACING = 5.5;    // along z, per side
export const MARKER_PER_SIDE = 12;
export const MARKER_Z_NEAR = 1.5;       // recycle once past the camera
export const MARKER_SPAN = MARKER_SPACING * MARKER_PER_SIDE;
export const LANDMARK_CLEAR_Z = 3.2;  // hide a marker this close in z to a camp landmark on its side

// Scroll a marker toward the camera and wrap it to the far end of the pool.
export function wrapMarkerZ(z, dz, near, span) {
  near = near === undefined ? MARKER_Z_NEAR : near;
  span = span > 0 ? span : MARKER_SPAN;
  let nz = Number(z) + (Number(dz) || 0);
  while (nz > near) nz -= span;
  while (nz <= near - span) nz += span;
  return nz;
}

// Flow accent 0..1: 0 below Flow (level < 2), 0.6 at Flow x4+, 1 at Rush.
export function flowAccent(level) {
  const lv = Math.floor(Number(level) || 0);
  if (lv >= 3) return 1;
  if (lv >= 2) return 0.6;
  return 0;
}

// True when a marker at z on the given side is too close to a visible camp
// landmark on the same side (landmarks sit at |x| ~3.15 and are wide).
export function hiddenByLandmark(z, side, landmarks) {
  if (!landmarks) return false;
  for (let i = 0; i < landmarks.length; i++) {
    const L = landmarks[i];
    if (!L || !L.visible) continue;
    const ls = L.x < 0 ? -1 : 1;
    if (ls !== side) continue;
    if (Math.abs(L.z - z) < LANDMARK_CLEAR_Z) return true;
  }
  return false;
}

const trailMarkersApi = Object.freeze({
  SNOW_SPRITE_SIZE, snowSpriteAlpha, snowSpritePixels, makeSnowSpriteTexture, applySnowSprite,
  MARKER_SIDE_X, MARKER_INNER_MIN, MARKER_SPACING, MARKER_PER_SIDE, MARKER_Z_NEAR, MARKER_SPAN, LANDMARK_CLEAR_Z,
  wrapMarkerZ, flowAccent, hiddenByLandmark, module: true
});
if (typeof window !== "undefined") {
  window.MushTrailMarkers = trailMarkersApi;
  window.__mushTrailMarkersLoaded = true;
}
