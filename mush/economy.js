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
    CONTINUE_GRACE: 1.6,     // seconds with no new obstacle after a call-back

    // Gate 7. Dogs in the line once each camp is planted: Yard, River Ice, Spruce
    // Cut, Blowout Ridge, Night Lamp, Village. Camps open 4, then 6, then 8. A
    // hitch only ever comes from a camp plant. It never buys pace.
    CAMP_DOGS: [2, 4, 6, 8, 8, 8],
    // The job each hitch slot (roster index) is built for. A dog whose job is
    // not the slot's job looks back at the sled: legal, worse, funny.
    SLOT_JOBS: ["lead", "wheel", "swing", "swing", "team", "team", "team", "team"],
    LOOKBACK_SECONDS: 0.6,   // one head turn, out and back
    LOOKBACK_EVERY: 5,       // seconds between look-backs for a wrong-slot dog
    LOOKBACK_HEAD_YAW: 1.2,  // radians the head bone turns at the peak (GLB husky)
    LOOKBACK_BODY_YAW: 0.45  // radians the whole dog twists at the peak (all meshes)
  };
  root.MushEconomy = E;
  if (typeof module !== "undefined" && module.exports) module.exports = E;
})(typeof window !== "undefined" ? window : global);
