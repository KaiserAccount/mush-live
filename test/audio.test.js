// node test/audio.test.js — procedural audio parameter mapping (mush/audio.js).
const assert = require("assert");
const A = require("../mush/audio.js");

const run = { unlocked: true, muted: false, paused: false, alive: true, airborne: false, speed: 13, biome: "River Ice", storm: false };

// Hiss: silent before gesture, muted, paused, dead, airborne.
assert.strictEqual(A.hissParams(Object.assign({}, run, { unlocked: false })).gain, 0);
assert.strictEqual(A.hissParams(Object.assign({}, run, { muted: true })).gain, 0);
assert.strictEqual(A.hissParams(Object.assign({}, run, { paused: true })).gain, 0);
assert.strictEqual(A.hissParams(Object.assign({}, run, { alive: false })).gain, 0);
assert.strictEqual(A.hissParams(Object.assign({}, run, { airborne: true })).gain, 0);
// Hiss scales smoothly with speed.
const slow = A.hissParams(Object.assign({}, run, { speed: 6 }));
const mid = A.hissParams(Object.assign({}, run, { speed: 13 }));
const fast = A.hissParams(Object.assign({}, run, { speed: 22 }));
assert.ok(slow.gain > 0 && slow.gain < mid.gain && mid.gain < fast.gain, "hiss gain rises with speed");
assert.ok(slow.freq < mid.freq && mid.freq < fast.freq, "hiss cutoff rises with speed");
assert.ok(fast.gain <= 0.15, "hiss stays subtle");
// Reuses the output object.
const reuse = { gain: -1, freq: -1 };
assert.strictEqual(A.hissParams(run, reuse), reuse);

// Wind: gated the same way (airborne does not silence wind), responds to biome/storm/speed.
assert.strictEqual(A.windParams(Object.assign({}, run, { unlocked: false })).gain, 0);
assert.strictEqual(A.windParams(Object.assign({}, run, { muted: true })).gain, 0);
assert.strictEqual(A.windParams(Object.assign({}, run, { paused: true })).gain, 0);
assert.strictEqual(A.windParams(Object.assign({}, run, { alive: false })).gain, 0);
assert.ok(A.windParams(Object.assign({}, run, { airborne: true })).gain > 0);
const river = A.windParams(run);
const ridge = A.windParams(Object.assign({}, run, { biome: "Blowout Ridge" }));
const storm = A.windParams(Object.assign({}, run, { storm: true }));
assert.ok(ridge.gain > river.gain, "Blowout Ridge windier than River Ice");
assert.ok(storm.gain > river.gain, "storm raises wind");
assert.ok(A.windParams(Object.assign({}, run, { speed: 22 })).gain > A.windParams(Object.assign({}, run, { speed: 4 })).gain, "speed raises wind");
assert.ok(storm.gain < 0.15, "wind stays a gentle bed");

// Stingers: pitch rises with chain, tiers are three-note chords, all bounded.
const n1 = A.stingerSpec("near", 1, 1), n4 = A.stingerSpec("near", 4, 2), n9 = A.stingerSpec("near", 9, 3);
assert.ok(n1.freqs[0] < n4.freqs[0] && n4.freqs[0] < n9.freqs[0], "near-miss pitch rises with chain");
const air = A.stingerSpec("air", 2, 1);
assert.ok(air.freqs[1] > air.freqs[0] && air.freqs[0] > n1.freqs[0] * 0.9, "air catch has a harmonic");
const tier = A.stingerSpec("tier", 6, 3);
assert.ok(tier.freqs[0] > 0 && tier.freqs[1] > tier.freqs[0] && tier.freqs[2] > tier.freqs[1], "tier chord");
[n1, n4, n9, air, tier].forEach((s) => { assert.ok(s.gain > 0 && s.gain <= 0.12); assert.ok(s.dur > 0.05 && s.dur < 1); s.freqs.forEach((f) => assert.ok(f >= 0 && f < 6000)); });
assert.ok(A.stingerSpec("near", 999, 3).freqs[0] < 4000, "chain pitch capped");

// Master: only after gesture and when not muted.
assert.strictEqual(A.masterTarget(false, false), 0);
assert.strictEqual(A.masterTarget(true, true), 0);
assert.strictEqual(A.masterTarget(false, true), 0);
assert.strictEqual(A.masterTarget(true, false), 1);

console.log("audio ok");
