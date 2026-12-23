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
    LOOKBACK_BODY_YAW: 0.45, // radians the whole dog twists at the peak (all meshes)

    // Gate 9. Six STUB buttons. Each does its mechanical effect and nothing
    // else: no price, no card, no network call. Constitution section 6.
    POUCH_MILES: 20,         // 1 Biscuit pouch: no hunger rise for this many miles
    POUCH_HUNGER: 0.05,      //   and the line is fed to this hunger now
    COAT_DRAIN_MULT: 0.92,   // 2 Red coat: heat drain multiplier, kept (cosmetic coat too)
    STOVE_DRAIN_MULT: 0.9,   // 3 Second stove: heat drain multiplier, kept
    PASS_DAYS: 7,            // 4 Trail pass: this week's coat plus slower hunger
    PASS_HUNGER_MULT: 0.7,   //   hunger rise multiplier while the pass is live
    // 5 Call the dog back uses CONTINUE_CAP: a stub never lifts the cap.
    // 6 Next camp plants the next camp ahead of the pin, never the delivery camp.

    // Game loop (design doc 2026-12-21, fun gates F1-F10).
    BAG_MAX: 6,              // F1 biscuits in the bag; full at the start of every run
    BAG_CAMP: 3,             //    biscuits added when a camp is planted
    BAG_TIN: 2,              //    biscuits in a biscuit tin on the trail
    WARMUP: 3.1,             // F4 seconds with no obstacle after a start, restart or call-back
    WAVE_MIN: 4,             //    obstacles per wave, picked between these
    WAVE_MAX: 7,
    REST: 2.6,               //    seconds of rest block (pickups only) between waves
    SHAKE: 0.35,             // F7 seconds a hit shakes the camera
    POP_MAX: 12,             //    point pop-ups on screen at most
    STORY_SECONDS: 5.5,      // F6 how long a story beat stays up (the run keeps going)
    // Warmth now comes from playing well, not from spamming biscuits:
    HUNGER_RATE: 0.04,       // hunger rise per second per dog (was 0.07 with an endless bag)
    STREAK_HEAT: 0.08,       // heat each time the streak reaches a multiple of 3
    TIN_HEAT: 0.15,          // heat from a biscuit tin (warm from the stove)
    COLD_MULT: 0.75,         // scales every biome's cold drain (tuned by bot play-tests)
    CAMP_HEAT: 0.35          // heat from a camp's fire when it is planted
  };
  root.MushEconomy = E;
  if (typeof module !== "undefined" && module.exports) module.exports = E;
})(typeof window !== "undefined" ? window : global);
