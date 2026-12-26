// node test/trail-markers.test.mjs — Wave 11 snow sprite + trail marker ES module (mush/trail-markers.js).
import assert from "node:assert/strict";
import fs from "node:fs";
import * as TM from "../mush/trail-markers.js";

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// Real ES module syntax, no CommonJS, no imports; loaded as a module by index.html.
{
  const src = fs.readFileSync(new URL("../mush/trail-markers.js", import.meta.url), "utf8");
  ok(/export\s+(function|const)/.test(src), "uses ES export");
  ok(!/module\.exports|require\(/.test(src), "no CommonJS");
  ok(!/^\s*import\s/m.test(src), "no imports (jsdom gates inline it)");
  const html = fs.readFileSync(new URL("../mush/index.html", import.meta.url), "utf8");
  ok(/<script type="module" src="trail-markers\.js"><\/script>/.test(html), "index.html loads trail-markers.js as a module");
  ok((html.match(/new THREE\.PointsMaterial\(/g) || []).length === 3, "three Points snow systems in index.html");
  ok(/applySnowSprite\(snowBits\.material/.test(html) && /applySnowSprite\(trailFx\.drift\.material/.test(html) && /applySnowSprite\(spray\.pts\.material/.test(html), "sprite applied to ambient, drift and spray");
}

// Radial alpha: solid centre, smooth falloff, 0 at and beyond the edge.
{
  const S = TM.SNOW_SPRITE_SIZE;
  ok(TM.snowSpriteAlpha(0, S) === 1, "centre opaque");
  ok(TM.snowSpriteAlpha(S / 2, S) === 0, "edge transparent");
  ok(TM.snowSpriteAlpha(S, S) === 0, "corner transparent");
  let prev = 1;
  for (let d = 0; d <= S / 2; d += 0.5) { const a = TM.snowSpriteAlpha(d, S); ok(a <= prev + 1e-12 && a >= 0 && a <= 1, "monotonic falloff at " + d); prev = a; }
  ok(TM.snowSpriteAlpha(S * 0.45, S) < 0.2, "outer ring soft");
}

// Pixel buffer: RGBA, white colour, round (corner alpha 0, centre ~255), reusable output.
{
  const S = 32;
  const px = TM.snowSpritePixels(S);
  ok(px.length === S * S * 4, "pixel length");
  ok(px[(16 * S + 16) * 4 + 3] > 240, "centre alpha high");
  ok(px[3] === 0 && px[(S - 1) * 4 + 3] === 0 && px[((S - 1) * S) * 4 + 3] === 0 && px[(S * S - 1) * 4 + 3] === 0, "all four corners transparent");
  ok(px[0] === 255 && px[1] === 255 && px[2] === 255, "white");
  const reuse = new Uint8Array(S * S * 4);
  ok(TM.snowSpritePixels(S, reuse) === reuse, "refills provided buffer");
  ok(reuse[(16 * S + 16) * 4 + 3] === px[(16 * S + 16) * 4 + 3], "same pixels");
}

// Texture builder: DataTexture fallback without DOM, shared settings.
{
  class DataTexture { constructor(data, w, h) { this.image = { data, width: w, height: h }; this.userData = {}; } }
  const T = { DataTexture, LinearFilter: 1006 };
  const tex = TM.makeSnowSpriteTexture(T, 32);
  ok(tex instanceof DataTexture, "DataTexture fallback");
  ok(tex.image.width === 32 && tex.image.data.length === 32 * 32 * 4, "texture size");
  ok(tex.needsUpdate === true && tex.generateMipmaps === false, "needsUpdate, no mipmaps");
  ok(tex.userData.mushSnowSprite === "data", "tagged");
  ok(TM.makeSnowSpriteTexture(null) === null, "no THREE -> null");
}

// applySnowSprite sets map, transparency, depthWrite false, alphaTest 0.01.
{
  const m = { transparent: false, depthWrite: true };
  const tex = {};
  ok(TM.applySnowSprite(m, tex) === true, "applied");
  ok(m.map === tex && m.transparent === true && m.depthWrite === false && m.alphaTest === 0.01 && m.needsUpdate === true, "material settings");
  ok(TM.applySnowSprite(null, tex) === false && TM.applySnowSprite(m, null) === false, "null-safe");
}

// Marker wrap: moves toward the camera, wraps within (near - span, near].
{
  ok(TM.MARKER_SIDE_X >= TM.MARKER_INNER_MIN && TM.MARKER_INNER_MIN >= 3.0, "markers outside lanes |x| >= 3.0");
  ok(TM.wrapMarkerZ(0, 1) === 1, "advances");
  const span = TM.MARKER_SPAN, near = TM.MARKER_Z_NEAR;
  const w = TM.wrapMarkerZ(near - 0.1, 0.3);
  ok(w <= near && w > near - span, "wrapped inside span: " + w);
  ok(Math.abs(w - (near - 0.1 + 0.3 - span)) < 1e-9, "wrap distance exact");
  let z = near - span + 0.01;
  for (let i = 0; i < 2000; i++) { z = TM.wrapMarkerZ(z, 0.37); assert.ok(z <= near + 1e-9 && z > near - span - 1e-9); }
  n++;
  ok(TM.wrapMarkerZ(1, 0) === 1, "zero step unchanged");
}

// Flow accent: off below Flow, on at Flow (level 2, x4+) and Rush.
{
  ok(TM.flowAccent(0) === 0 && TM.flowAccent(1) === 0, "no accent below Flow");
  ok(TM.flowAccent(2) > 0, "Flow accent");
  ok(TM.flowAccent(3) > TM.flowAccent(2), "Rush stronger");
  ok(TM.flowAccent(undefined) === 0, "undefined -> 0");
}

// Landmark clearance: same side and close in z hides; other side or far does not.
{
  const L = [{ x: -3.15, z: -10, visible: true }, { x: 3.15, z: -20, visible: true }, { x: -3.15, z: -30, visible: false }];
  ok(TM.hiddenByLandmark(-11, -1, L) === true, "near landmark same side hidden");
  ok(TM.hiddenByLandmark(-11, 1, L) === false, "other side not hidden");
  ok(TM.hiddenByLandmark(-15, -1, L) === false, "far in z not hidden");
  ok(TM.hiddenByLandmark(-30, -1, L) === false, "invisible landmark ignored");
  ok(TM.hiddenByLandmark(0, -1, null) === false, "null-safe");
}

console.log("trail-markers ok (" + n + " checks)");
