// MUSH trail landmarks: pure placement math for the 5 camp silhouettes.
// No DOM, no Three.js, no allocation in the hot path (returns numbers only).
// The world scrolls at `speed` units/s while miles advance at speed * 0.08
// miles/s (index.html tick), so one mile is 12.5 world units along the trail.
(function (root) {
  var LOOP = 320;
  var UNITS_PER_MILE = 12.5;
  // The 5 camps after the Yard, at the mile markers already in CAMPS.
  var LANDMARKS = [
    { id: "river-ice", camp: "River Ice", mile: 40, side: -1 },
    { id: "spruce-cut", camp: "Spruce Cut", mile: 95, side: 1 },
    { id: "blowout-ridge", camp: "Blowout Ridge", mile: 160, side: -1 },
    { id: "night-lamp", camp: "Night Lamp", mile: 235, side: 1 },
    { id: "village", camp: "Village", mile: 320, side: -1 }
  ];

  // Signed miles from `mile` to the nearest occurrence of camp `campMile`.
  // Positive = ahead, negative = behind. Camps repeat every LOOP miles.
  // Village sits at 320, 640, ... (never at mile 0, which is the Yard).
  function signedMiles(mile, campMile, loop) {
    loop = loop || LOOP;
    var m = Number(mile) || 0;
    if (campMile >= loop) {
      var k = Math.round(m / loop) * loop;
      if (k < loop) k = loop;
      return k - m;
    }
    var mod = ((m % loop) + loop) % loop;
    var d = campMile - mod;
    if (d > loop / 2) d -= loop;
    if (d < -loop / 2) d += loop;
    return d;
  }

  // World z for a landmark: ahead of the sled is negative z.
  function landmarkZ(mile, campMile) {
    var z = -signedMiles(mile, campMile) * UNITS_PER_MILE;
    return z === 0 ? 0 : z;
  }

  // Route-timeline label anchor for camp index i of n: "start" hugs the left
  // edge of its dot, "end" hugs the right edge of its dot, others centered.
  function labelAnchor(i, n) {
    if (i === 0) return "start";
    if (i === n - 1) return "end";
    return "middle";
  }

  var api = { LOOP: LOOP, UNITS_PER_MILE: UNITS_PER_MILE, LANDMARKS: LANDMARKS, signedMiles: signedMiles, landmarkZ: landmarkZ, labelAnchor: labelAnchor };
  root.MushTrail = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : global);
