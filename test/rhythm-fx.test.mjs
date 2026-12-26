// node test/rhythm-fx.test.mjs — Trail Rhythm FX ES module (mush/rhythm-fx.js).
import assert from "node:assert/strict";
import fs from "node:fs";
import * as FX from "../mush/rhythm-fx.js";

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// Real ES module syntax, no CommonJS.
{
  const src = fs.readFileSync(new URL("../mush/rhythm-fx.js", import.meta.url), "utf8");
  ok(/export\s+(function|const)/.test(src), "uses ES export");
  ok(!/module\.exports|require\(/.test(src), "no CommonJS");
  const html = fs.readFileSync(new URL("../mush/index.html", import.meta.url), "utf8");
  ok(/<script type="module" src="rhythm-fx\.js"><\/script>/.test(html), "index.html loads rhythm-fx.js as a module");
}

// Meter fill: full right after a link, linear decay, clamped.
{
  ok(FX.meterFill(FX.DECAY) === 1, "full at DECAY");
  ok(Math.abs(FX.meterFill(FX.DECAY / 2) - 0.5) < 1e-9, "half");
  ok(FX.meterFill(0) === 0, "empty at 0");
  ok(FX.meterFill(-3) === 0, "clamped low");
  ok(FX.meterFill(99) === 1, "clamped high");
  ok(FX.meterFill(undefined) === 0, "undefined -> 0");
  let prev = 2;
  for (let t = FX.DECAY; t >= 0; t -= 0.25) { const f = FX.meterFill(t); ok(f <= prev, "monotonic decay"); prev = f; }
}

// Badge view: hidden at level 0, tier + chain label, fill transform.
{
  const v0 = FX.badgeView(0, 0, 0, true);
  ok(v0.show === false && v0.label === "", "hidden at level 0");
  const v1 = FX.badgeView(1, 2, FX.DECAY, true);
  ok(v1.show && v1.tier === "Warm" && v1.label === "Warm \u00d72" && v1.fill === 1 && v1.transform === "scaleX(1.000)", "Warm x2 " + JSON.stringify(v1));
  const v2 = FX.badgeView(2, 4, FX.DECAY / 4, true);
  ok(v2.tier === "Flow" && v2.label === "Flow \u00d74" && v2.transform === "scaleX(0.250)", "Flow x4 " + v2.transform);
  const v3 = FX.badgeView(3, 7, 1.1, true);
  ok(v3.tier === "Rush" && v3.label === "Rush \u00d77", "Rush x7");
  ok(FX.badgeView(3, 7, 1.1, false).show === false, "hidden when not alive");
  ok(FX.badgeView(9, 12, 2, true).level === 3, "level capped at 3");
  const reuse = { keep: 1 };
  ok(FX.badgeView(2, 3, 2, true, reuse) === reuse && reuse.keep === 1, "writes into caller object");
}

// FOV target and spray burst size.
{
  ok(FX.fovTarget(52, 4.8) === 56.8, "fov adds boost");
  ok(FX.fovTarget(52, 0) === 52 && FX.fovTarget(52, -1) === 52 && FX.fovTarget(52, NaN) === 52, "no boost");
  ok(FX.sprayBurstCount(0) === 10 && FX.sprayBurstCount(1) === 24 && FX.sprayBurstCount(0.5) === 17, "burst 10..24");
  ok(FX.sprayBurstCount(5) === 24 && FX.sprayBurstCount(-1) === 10, "burst clamped");
}

// Matches the chain rules in mush/rhythm.js (tiers Warm/Flow/Rush, same DECAY).
{
  const { createRequire } = await import("node:module");
  const R = createRequire(import.meta.url)("../mush/rhythm.js");
  ok(R.DECAY === FX.DECAY, "same decay window");
  ok(JSON.stringify(R.LEVEL_NAMES) === JSON.stringify(FX.LEVEL_NAMES), "same tier names");
  const r = R.create();
  const out = {};
  const labels = [];
  for (let i = 0; i < 6; i++) { r.onNearMiss(); FX.badgeView(r.level, r.count, r.timer, true, out); labels.push(out.label); }
  assert.deepStrictEqual(labels, ["Warm \u00d71", "Warm \u00d72", "Flow \u00d73", "Flow \u00d74", "Flow \u00d75", "Rush \u00d76"]);
  n++;
  r.step(2.75);
  FX.badgeView(r.level, r.count, r.timer, true, out);
  ok(Math.abs(out.fill - 0.5) < 1e-9, "half decayed after 2.75 s: " + out.fill);
  r.step(3);
  FX.badgeView(r.level, r.count, r.timer, true, out);
  ok(out.show === false, "hidden after chain dies");
}

console.log("rhythm-fx: " + n + " checks passed");
