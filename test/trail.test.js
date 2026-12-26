// node test/trail.test.js — camp landmark placement and timeline label anchors (mush/trail.js).
const assert = require("assert");
const T = require("../mush/trail.js");

// Landmark table matches the CAMPS mile markers in index.html.
{
  const fs = require("fs");
  const html = fs.readFileSync(require("path").join(__dirname, "../mush/index.html"), "utf8");
  const camps = [...html.matchAll(/\{ name: "([^"]+)", mile: (\d+) \}/g)].map((m) => ({ name: m[1], mile: Number(m[2]) }));
  assert.strictEqual(camps.length, 6);
  assert.deepStrictEqual(T.LANDMARKS.map((l) => l.camp), camps.slice(1).map((c) => c.name));
  assert.deepStrictEqual(T.LANDMARKS.map((l) => l.mile), camps.slice(1).map((c) => c.mile));
  assert.strictEqual(new Set(T.LANDMARKS.map((l) => l.id)).size, 5);
}

// Ahead is negative z, behind is positive z, 12.5 units per mile.
assert.strictEqual(T.landmarkZ(0, 40), -500);
assert.strictEqual(T.landmarkZ(40, 40), 0);
assert.strictEqual(T.landmarkZ(41, 40), 12.5);
assert.strictEqual(T.signedMiles(38, 40), 2);

// Loop wrap: from mile 300 the next River Ice (mile 360) is 60 ahead.
assert.strictEqual(T.signedMiles(300, 40), 60);
assert.strictEqual(T.signedMiles(620, 40), 60);

// Village is 320 ahead at the Yard, reached at 320, behind just after, and repeats.
assert.strictEqual(T.signedMiles(0, 320), 320);
assert.strictEqual(T.signedMiles(10, 320), 310);
assert.strictEqual(T.signedMiles(319, 320), 1);
assert.strictEqual(T.signedMiles(320, 320), 0);
assert.strictEqual(T.signedMiles(321, 320), -1);
assert.strictEqual(T.signedMiles(470, 320), -150);
assert.strictEqual(T.signedMiles(640, 320), 0);
assert.strictEqual(T.signedMiles(330, 320), -10);

// Landmarks move toward the camera as miles advance, at ground speed.
{
  let prev = T.landmarkZ(30, 40);
  for (let m = 30.1; m < 44; m += 0.1) {
    const z = T.landmarkZ(m, 40);
    assert.ok(z > prev, "landmark z should increase with mile");
    prev = z;
  }
}

// Label anchors: first left-hugging, last right-hugging, middle centered.
assert.deepStrictEqual([0, 1, 2, 3, 4, 5].map((i) => T.labelAnchor(i, 6)), ["start", "middle", "middle", "middle", "middle", "end"]);

console.log("trail.test.js: all assertions passed");
