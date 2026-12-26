// node test/rhythm.test.js — Trail Rhythm chains (mush/rhythm.js).
const assert = require("assert");
const R = require("../mush/rhythm.js");

const snap = (r) => r.snapshot();

// Fresh state is idle.
{
  const r = R.create();
  const s = snap(r);
  assert.strictEqual(s.count, 0);
  assert.strictEqual(s.level, 0);
  assert.strictEqual(s.fovKick, 0);
  assert.strictEqual(r.fovBoost(true), 0);
  assert.strictEqual(r.gallopScale(), 1);
}

// Near-miss chain climbs Warm (1) -> Flow (3) -> Rush (6), capped feel at level 3.
{
  const r = R.create();
  const levels = [];
  for (let i = 0; i < 7; i++) { r.onNearMiss(); levels.push(r.level); }
  assert.deepStrictEqual(levels, [1, 1, 2, 2, 2, 3, 3]);
  const s = snap(r);
  assert.strictEqual(s.count, 7);
  assert.strictEqual(s.nearMisses, 7);
  assert.strictEqual(s.bestChain, 7);
  assert.strictEqual(s.levelName, "Rush");
  assert.ok(s.fovKick > 0 && s.fovKick <= 1);
  assert.ok(s.bursts > 0);
  assert.ok(Math.abs(r.gallopScale() - 1.24) < 1e-9);
  const boost = r.fovBoost(true);
  assert.ok(boost > 4.5 && boost <= R.FOV_MAX, "boost " + boost);
  // Renderer takes the pending bursts once.
  assert.ok(r.takeBursts() > 0);
  assert.strictEqual(r.takeBursts(), 0);
}

// Air catches: first +1, consecutive air catches +2; decay timer refreshes and expires.
{
  const r = R.create();
  r.onAirCatch();
  assert.strictEqual(r.count, 1);
  r.onAirCatch();
  assert.strictEqual(r.count, 3);
  assert.strictEqual(r.level, 2);
  r.onAirCatch();
  assert.strictEqual(r.count, 5);
  assert.strictEqual(snap(r).airChains, 3);
  // A near miss breaks the air-catch run, so the next air catch adds 1 again.
  r.onNearMiss();
  assert.strictEqual(r.count, 6);
  r.onAirCatch();
  assert.strictEqual(r.count, 7);
  // Timer: still alive just before 5.5 s, gone after.
  r.step(R.DECAY - 0.1);
  assert.strictEqual(r.count, 7);
  assert.ok(snap(r).fovKick === 0, "fov kick eases out well before the chain decays");
  r.step(0.2);
  assert.strictEqual(r.count, 0);
  assert.strictEqual(r.level, 0);
  assert.strictEqual(snap(r).bestChain, 7);
  // After expiry an air catch starts a new run at +1.
  r.onAirCatch();
  assert.strictEqual(r.count, 1);
}

// Refresh: a link inside the window keeps the chain alive past the original expiry.
{
  const r = R.create();
  r.onNearMiss();
  r.step(4);
  r.onNearMiss();
  r.step(4);
  assert.strictEqual(r.count, 2);
}

// Hit / restart reset clears chain, level, timer and FOV kick.
{
  const r = R.create();
  for (let i = 0; i < 6; i++) r.onNearMiss();
  r.onAirCatch();
  r.onHit();
  const s = snap(r);
  assert.strictEqual(s.count, 0);
  assert.strictEqual(s.level, 0);
  assert.strictEqual(s.timer, 0);
  assert.strictEqual(s.fovKick, 0);
  assert.strictEqual(s.bursts, 0);
  assert.strictEqual(r.fovBoost(true), 0);
  r.onNearMiss();
  r.reset();
  assert.strictEqual(r.count, 0);
}

// Shake off (motion off) suppresses the FOV kick output; badge/gallop still work.
{
  const r = R.create();
  for (let i = 0; i < 6; i++) r.onNearMiss();
  assert.ok(r.fovBoost(true) > 0);
  assert.strictEqual(r.fovBoost(false), 0);
  assert.ok(r.gallopScale() > 1);
}

console.log("rhythm ok");
