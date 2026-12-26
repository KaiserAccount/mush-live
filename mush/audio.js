// MUSH procedural audio: pure parameter mapping for the zero-dependency Web
// Audio engine in index.html (adaptive snow-runner hiss, storm wind bed, Trail
// Rhythm chain stingers). No DOM, no AudioContext, no allocation beyond the
// small result object the caller reuses. Loaded before the game script; also
// loadable from node for tests.
(function (root) {
  function clamp(x, lo, hi) { x = Number(x); if (!(x === x)) x = lo; return x < lo ? lo : x > hi ? hi : x; }

  // Snow-runner hiss: band-passed noise. Louder and brighter as the sled speeds
  // up; silent before the first gesture, when muted, paused, on the fail card,
  // or while the sled is airborne (runners off the snow).
  function hissParams(s, out) {
    out = out || { gain: 0, freq: 0 };
    var silent = !s || !s.unlocked || !!s.muted || !!s.paused || s.alive === false || !!s.airborne;
    var t = clamp(((s && s.speed) || 0) / 22, 0, 1);
    out.gain = silent ? 0 : 0.025 + 0.11 * t;
    out.freq = 900 + 2600 * t;
    return out;
  }

  // Wind bed: low-passed noise. Biome sets the base, storms and Blowout Ridge
  // gusts raise it, speed adds a little. Silent before gesture / muted / paused / dead.
  var BIOME_WIND = { "River Ice": 0.35, "Spruce Cut": 0.3, "Blowout Ridge": 0.8, "Night Lamp": 0.5, "Village": 0.2 };
  function windParams(s, out) {
    out = out || { gain: 0, freq: 0 };
    var silent = !s || !s.unlocked || !!s.muted || !!s.paused || s.alive === false;
    var base = s && BIOME_WIND.hasOwnProperty(s.biome) ? BIOME_WIND[s.biome] : 0.35;
    var storm = s && s.storm ? 1 : 0;
    var t = clamp(((s && s.speed) || 0) / 22, 0, 1);
    var level = clamp(base + storm * 0.45 + t * 0.25, 0, 1.5);
    out.gain = silent ? 0 : 0.02 + 0.075 * level;
    out.freq = 220 + 380 * level;
    return out;
  }

  // Trail Rhythm stingers. kind: "near" (near miss), "air" (air catch),
  // "tier" (chain reached Warm / Flow / Rush). Pitch rises subtly with the
  // chain count (one semitone per link, capped) and a little per tier.
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function stingerSpec(kind, chain, level, out) {
    out = out || { freqs: [0, 0, 0], dur: 0, gain: 0, type: "sine" };
    var c = Math.max(0, Math.floor(Number(chain) || 0));
    var lv = clamp(level || 0, 0, 3);
    var semis = Math.min(c, 10);
    var ratio = Math.pow(2, semis / 12);
    var f = out.freqs;
    if (kind === "tier") {
      var rootHz = 392 * Math.pow(2, lv / 12);
      f[0] = rootHz; f[1] = rootHz * 1.25; f[2] = rootHz * 1.5;
      out.dur = 0.42; out.gain = 0.09; out.type = "triangle";
    } else if (kind === "air") {
      var a = 659.25 * ratio;
      f[0] = a; f[1] = a * 2; f[2] = 0;
      out.dur = 0.26; out.gain = 0.08; out.type = "sine";
    } else {
      var n = 523.25 * Math.pow(2, PENTA[Math.min(c, PENTA.length - 1)] / 12) * Math.pow(2, lv / 24);
      f[0] = n; f[1] = n * 1.5; f[2] = 0;
      out.dur = 0.18; out.gain = 0.07; out.type = "sine";
    }
    return out;
  }

  // Master gain target: 0 until the first trusted gesture and whenever muted.
  function masterTarget(unlocked, muted) { return unlocked && !muted ? 1 : 0; }

  var api = { hissParams: hissParams, windParams: windParams, stingerSpec: stingerSpec, masterTarget: masterTarget, BIOME_WIND: BIOME_WIND };
  root.MushAudio = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : global);
