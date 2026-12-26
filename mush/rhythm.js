// MUSH Trail Rhythm: near-miss and air-catch chains, as feel only.
// Pure logic, no DOM, no Three.js, no clock of its own, no score. It never
// touches speed, points, streak, heat or the bag: index.html reads the state
// and turns it into camera FOV kick, snow spray, husky gallop energy and a
// small HUD badge. Loaded before the game script; also loadable from node.
(function (root) {
  var DECAY = 5.5;          // seconds a chain stays alive after its last link
  var LEVEL_AT = [1, 3, 6]; // chain count where Warm (1), Flow (2), Rush (3) begin
  var LEVEL_NAMES = ["", "Warm", "Flow", "Rush"];
  var KICK_DECAY = 2.6;     // fovKick impulse falls to ~0 in about 0.4 s
  var FOV_MAX = 6;          // degrees, the most the camera may widen
  var LEVEL_FOV = [0, 1.5, 3, 4.5];

  function levelFor(count) {
    var l = 0;
    for (var i = 0; i < LEVEL_AT.length; i++) if (count >= LEVEL_AT[i]) l = i + 1;
    return l;
  }

  function create() {
    var s = {
      count: 0, level: 0, timer: 0, bestChain: 0,
      nearMisses: 0, airChains: 0, airRun: 0,
      fovKick: 0, bursts: 0, burstStrength: 0
    };

    function link(n, kick, burst) {
      s.count += n;
      s.level = levelFor(s.count);
      s.timer = DECAY;
      if (s.count > s.bestChain) s.bestChain = s.count;
      s.fovKick = Math.min(1, Math.max(s.fovKick, kick));
      s.bursts += 1;
      s.burstStrength = Math.max(s.burstStrength, burst);
    }

    // One obstacle in an adjacent lane passed the sled without a hit.
    function onNearMiss() {
      s.nearMisses += 1;
      s.airRun = 0;
      link(1, 0.55 + s.level * 0.1, 0.6);
      return s.level;
    }

    // A biscuit thrown mid-jump (air catch). Back-to-back air catches add 2.
    function onAirCatch() {
      s.airChains += 1;
      s.airRun += 1;
      link(s.airRun >= 2 ? 2 : 1, 1, 1);
      return s.level;
    }

    // Obstacle hit, game over, restart: the chain is gone.
    function reset() {
      s.count = 0;
      s.level = 0;
      s.timer = 0;
      s.airRun = 0;
      s.fovKick = 0;
      s.bursts = 0;
      s.burstStrength = 0;
    }

    function step(dt) {
      if (!(dt > 0)) return;
      if (s.fovKick > 0) {
        s.fovKick -= dt * KICK_DECAY;
        if (s.fovKick < 0.001) s.fovKick = 0;
      }
      if (s.count > 0) {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.count = 0;
          s.level = 0;
          s.timer = 0;
          s.airRun = 0;
        }
      }
    }

    // Camera widening in degrees (0..FOV_MAX). With motion off (shake setting
    // off) it is always 0.
    function fovBoost(motionOn) {
      if (!motionOn || s.level === 0 && s.fovKick === 0) return 0;
      return Math.min(FOV_MAX, LEVEL_FOV[s.level] + s.fovKick * 1.5);
    }

    // Husky gallop animation speed multiplier.
    function gallopScale() { return 1 + s.level * 0.08; }

    // Hand the pending snow-spray bursts to the renderer (0 when none).
    function takeBursts() {
      var b = s.bursts > 0 ? s.burstStrength : 0;
      s.bursts = 0;
      s.burstStrength = 0;
      return b;
    }

    function snapshot() {
      return {
        count: s.count, level: s.level, levelName: LEVEL_NAMES[s.level], timer: s.timer,
        bestChain: s.bestChain, nearMisses: s.nearMisses, airChains: s.airChains,
        fovKick: s.fovKick, bursts: s.bursts
      };
    }

    return {
      onNearMiss: onNearMiss, onAirCatch: onAirCatch, onHit: reset, reset: reset,
      step: step, fovBoost: fovBoost, gallopScale: gallopScale, takeBursts: takeBursts,
      snapshot: snapshot,
      get count() { return s.count; },
      get level() { return s.level; },
      get timer() { return s.timer; }
    };
  }

  var api = { create: create, levelFor: levelFor, DECAY: DECAY, FOV_MAX: FOV_MAX, LEVEL_NAMES: LEVEL_NAMES };
  root.MushRhythm = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : global);
