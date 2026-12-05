// MUSH economy numbers for the red-gate fixes (gates 6, 7, 9, 10).
// One module, no logic. The render loop and orders.js read these by name.
// Loaded before orders.js. Also loadable from node (tests).
(function (root) {
  var E = {
    // Gate 6. Miles of Village light held past each Village camp (320).
    // Kept under the 40-mile River Ice leg so the next loop still opens on River.
    VILLAGE_BAND: 30,

    // Gate 10. "Call the dog back" resumes from the fail point, free, this many
    // times per run. After that the pin is the only way on.
    CONTINUE_CAP: 2,
    CONTINUE_HEAT: 0.6,      // heat when the dog rejoins
    CONTINUE_HUNGER: 0.15,   // line hunger when the dog rejoins (same as a pin restart)
    CONTINUE_GRACE: 1.6      // seconds with no new obstacle after a call-back
  };
  root.MushEconomy = E;
  if (typeof module !== "undefined" && module.exports) module.exports = E;
})(typeof window !== "undefined" ? window : global);
