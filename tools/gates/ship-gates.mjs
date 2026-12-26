// MUSH ship-ready gates (F11-F19). Pass/fail checks for the "Ship-ready
// checklist" in the design doc (2026-12-22), written before the build.
// Same page API as gates.mjs. Pages open on the title screen and the harness
// presses Mush, except where a gate asks for { noAutoStart }.

const quietTrail = (p) => p.ev(`(obstacles.forEach((o) => { o.live = false; o.mesh.visible = false; }), pickups.forEach((k) => { k.live = false; k.mesh.visible = false; }), spawnIn = 999, pickupIn = 999, heat = 1, true)`);
const keepWarm = (p) => p.ev(`(heat = 1, dogObjs.forEach((d) => { d.hunger = Math.min(d.hunger, 0.3); }), true)`);
const place = (p, kind, laneIdx, z) => p.ev(`(() => {
  const o = obstacles.find((x) => !x.live);
  fillObstacle(o, ${JSON.stringify(kind)});
  o.lane = ${laneIdx} * 1.7; o.mesh.position.set(${laneIdx} * 1.7, 0, ${z}); o.mesh.visible = true; o.live = true; o.judged = false;
  return true;
})()`);
const crossTo = async (p, campMile) => {
  await p.ev(`(lastPlantedMile = ${campMile} - 5, mile = ${campMile} - 0.05, true)`);
  await p.advance(1200);
  await keepWarm(p);
};
const banner = (p) => p.ev(`(document.getElementById("story") || {}).textContent || ""`);
const shown = (p, id) => p.ev(`(() => { const el = document.getElementById(${JSON.stringify(id)}); return !!el && el.classList.contains("show"); })()`);
const need = async (p, names) => {
  const missing = [];
  for (const n of names) if (!(await p.ev(`typeof ${n} !== "undefined"`))) missing.push(n);
  return missing;
};

export const SHIP_GATES = [
  { id: "F11", name: "Title screen: waits for Mush, shows best, rank and tasks; Enter or a tap starts", open: { noAutoStart: true }, async run(p) {
    if (!(await p.ev(`!!document.getElementById("title")`))) return { pass: false, detail: "not built: #title" };
    const up = await shown(p, "title");
    const m0 = await p.ev("mile");
    await p.advance(2000);
    const r = await p.ev(`({ mile, live: obstacles.filter((o) => o.live).length, text: document.getElementById("title").textContent, tasks: document.querySelectorAll("#title-tasks li").length })`);
    const frozen = Math.abs(r.mile - m0) < 1e-6 && r.live === 0;
    const info = /best/i.test(r.text) && /greenhorn/i.test(r.text) && r.tasks === 3;
    await p.key("Enter");
    await p.advance(100);
    const gone = !(await shown(p, "title"));
    const m1 = await p.ev("mile");
    await p.advance(1000);
    const moving = (await p.ev("mile")) > m1;
    const pass = up && frozen && info && gone && moving;
    return { pass, detail: `title up at boot ${up}; frozen for 2 s (mile ${(+m0).toFixed(2)} -> ${(+r.mile).toFixed(2)}, ${r.live} obstacles) ${frozen}; shows best, rank and ${r.tasks} tasks ${info}; Enter closes it ${gone} and the sled moves ${moving}` };
  } },
  { id: "F12", name: "Pause: P, the pause button and leaving the tab all stop the run; resume picks up", async run(p) {
    const miss = await need(p, ["paused"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await keepWarm(p);
    const out = [];
    const check = async (name, act, resume) => {
      await act();
      await p.advance(100);
      const m0 = await p.ev("mile");
      await p.advance(2000);
      const m1 = await p.ev("mile");
      const card = await shown(p, "pausecard");
      await resume();
      await p.advance(100);
      const m2 = await p.ev("mile");
      await p.advance(1000);
      const m3 = await p.ev("mile");
      await keepWarm(p);
      out.push([name, Math.abs(m1 - m0) < 1e-6 && card && m3 > m2]);
    };
    await check("P key", () => p.key("p"), () => p.key("p"));
    await check("pause button", () => p.click("#pausebtn"), () => p.click("#resume"));
    await check("tab hidden", () => p.ev(`(Object.defineProperty(document, "hidden", { configurable: true, get: () => true }), document.dispatchEvent(new Event("visibilitychange")), true)`),
      () => p.ev(`(Object.defineProperty(document, "hidden", { configurable: true, get: () => false }), document.getElementById("resume").click(), true)`));
    const bad = out.filter(([, ok]) => !ok).map(([n]) => n);
    return { pass: bad.length === 0, detail: `${out.length - bad.length}/${out.length} ways pause and resume cleanly` + (bad.length ? ` (failed: ${bad.join(", ")})` : "") };
  } },
  { id: "F13", name: "Chapter 2 'The Storm Road': 5 new beats on loop 2, each once; the storm changes play", async run(p) {
    const miss = await need(p, ["STORY", "stormAt"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    for (const m of [40, 95, 160, 235, 320]) await crossTo(p, m);
    const fog1 = await p.ev(`(mile = 50, applyBiome(), scene.fog.far)`);
    const ch2 = await p.ev(`STORY.filter((s) => s.chapter === 2).map((s) => ({ camp: s.camp, speaker: s.speaker }))`);
    const seen = [];
    let first = "";
    for (const [i, m] of [360, 415, 480, 555, 640].entries()) {
      await crossTo(p, m);
      const t = await banner(p);
      if (i === 0) first = t;
      const want = ch2.find((s) => s.camp === ["River Ice", "Spruce Cut", "Blowout Ridge", "Night Lamp", "Village"][i]);
      seen.push(!!want && t.indexOf(want.speaker) !== -1);
    }
    const journal = await p.ev("prog.journal.length");
    await p.advance(7000);
    await keepWarm(p);
    await crossTo(p, 680);
    const loop3 = (await banner(p)).trim();
    const storm = await p.ev(`(() => { mile = 370; applyBiome(); return { fog: scene.fog.far, s1: stormAt(50), s2: stormAt(370), gusty: gustyAt(370), calm: gustyAt(50) }; })()`);
    const pass = ch2.length === 5 && seen.every(Boolean) && /Chapter 2/.test(first) && journal === 11 && loop3 === "" &&
      storm.s2 && !storm.s1 && storm.fog < fog1 && storm.gusty && !storm.calm;
    return { pass, detail: `${ch2.length} chapter 2 beats; shown with the right speaker: ${seen.map((v) => (v ? "y" : "n")).join(" ")}; first opens with "Chapter 2": ${/Chapter 2/.test(first)}; journal ${journal} (want 11); loop 3 banner "${loop3.slice(0, 30)}"; storm on loop 2 ${storm.s2}, not loop 1 ${!storm.s1}, fog ${(+storm.fog).toFixed(0)} vs ${(+fog1).toFixed(0)}, gusts off the ridge on loop 2 ${storm.gusty} (loop 1 ${storm.calm})` };
  } },
  { id: "F14", name: "Fair wind: a gust is warned first and never shoves you into an obstacle", async run(p) {
    const miss = await need(p, ["startGust"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await p.ev(`(mile = 170, lastPlantedMile = 160, lane = 0, laneX = 0, true)`);
    await quietTrail(p);
    await p.ev("startGust(1)");
    await p.advance(100);
    const warned = await shown(p, "gust");
    const early = await p.ev("lane");
    await p.advance(1100);
    const moved = await p.ev("lane");
    await keepWarm(p);
    await p.ev(`(lane = 0, laneX = 0, true)`);
    await p.advance(400);
    await quietTrail(p);
    // A log in the next lane that will be 4 m ahead when the gust lands.
    await place(p, "log", 1, "-(4 + 0.7 * speed)");
    await p.ev("startGust(1)");
    const hits0 = await p.ev("runStats.streak");
    await p.advance(1200);
    const safe = await p.ev(`({ lane, alive })`);
    const pass = warned && early === 0 && moved === 1 && safe.lane === 0 && safe.alive;
    return { pass, detail: `warning shown before the shove ${warned}; lane during warning ${early}, after ${moved} (want 0 then 1); with a log in the next lane the gust held you in lane ${safe.lane} (want 0)` };
  } },
  { id: "F15", name: "Comeback help: 3 fails at one pin ease the pace; a new camp ends it", async run(p) {
    const miss = await need(p, ["assist", "speedCap"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    const cap0 = await p.ev("speedCap()");
    for (let i = 0; i < 3; i++) { await p.ev(`(alive && fail("Gate check."), true)`); await p.click("#again"); await p.advance(200); }
    const on = await p.ev(`({ assist, cap: speedCap() })`);
    await keepWarm(p);
    await p.ev(`(mile = MushOrders.campsCrossed(lastPlantedMile, lastPlantedMile + 320)[0].mile - 0.05, true)`);
    await p.advance(1200);
    const off = await p.ev(`({ assist, cap: speedCap() })`);
    const pass = !!on.assist && on.cap < cap0 && !off.assist && off.cap === cap0;
    return { pass, detail: `top speed ${cap0}; after 3 fails at the pin: help ${on.assist}, top speed ${on.cap}; after the next camp: help ${off.assist}, top speed ${off.cap}` };
  } },
  { id: "F16", name: "Air catch: a biscuit thrown mid-jump feeds the two hungriest dogs for one biscuit", async run(p) {
    await p.ev("dogObjs.forEach((d) => { d.hunger = 0.8; })");
    const bag0 = await p.ev("bag");
    await p.ev("throwBiscuit()");
    const ground = await p.ev(`dogObjs.slice(0, dogsUnlocked).filter((d) => d.hunger <= 0.06).length`);
    await p.ev("dogObjs.forEach((d) => { d.hunger = 0.8; })");
    await p.key("ArrowUp");
    await p.advance(150);
    await p.ev("throwBiscuit()");
    const air = await p.ev(`({ fed: dogObjs.slice(0, dogsUnlocked).filter((d) => d.hunger <= 0.06).length, bag })`);
    const pass = ground === 1 && air.fed === 2 && air.bag === bag0 - 2;
    return { pass, detail: `on the ground one biscuit fed ${ground} dog (want 1); mid-jump one biscuit fed ${air.fed} (want 2); bag ${bag0} -> ${air.bag} (want 2 used)` };
  } },
  { id: "F17", name: "Settings: shake off stops shake and flash; two taps reset all progress", open: { noAutoStart: true }, async run(p) {
    const miss = await need(p, ["settings"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await p.ev(`(prog.rank = 2, prog.best = 999, saveProg(), true)`);
    await p.click("#shake-toggle");
    const off = await p.ev("settings.shake === false && JSON.parse(localStorage.getItem('mush-settings-v1') || '{}').shake === false");
    await p.click("#reset-progress");
    const armed = await p.ev(`({ rank: prog.rank, label: document.getElementById("reset-progress").textContent })`);
    await p.click("#reset-progress");
    const wiped = await p.ev(`({ rank: prog.rank, best: prog.best, saved: JSON.parse(localStorage.getItem("mush-progress-v1") || "{}").rank || 0 })`);
    await p.click("#start");
    await p.advance(100);
    await quietTrail(p);
    await place(p, "log", 0, -1.2);
    await p.advance(200);
    const sh = await p.ev(`({ shake, flash: document.getElementById("flash").style.opacity || "0" })`);
    const pass = off && armed.rank === 2 && /again/i.test(armed.label) && wiped.rank === 0 && wiped.best === 0 && wiped.saved === 0 && sh.shake === 0 && +sh.flash === 0;
    return { pass, detail: `shake off saved ${off}; first reset tap only asks ("${armed.label}", rank still ${armed.rank}); second tap: rank ${wiped.rank}, best ${wiped.best}, saved rank ${wiped.saved}; hit with shake off: shake ${sh.shake}, flash ${sh.flash}` };
  } },
  { id: "F18", name: "Hard devices: no WebGL shows a clear message; no storage still plays", async run(p, ctx) {
    const a = await ctx.open({ noWebGL: true, noAutoStart: true });
    let gl;
    try {
      gl = await a.ev(`({ msg: (() => { const el = document.getElementById("nogl"); return !!el && el.classList.contains("show") && /3D/.test(el.textContent); })(), hud: getComputedStyle(document.getElementById("hud")).display })`);
      gl.errors = a.errors().length;
    } finally { await a.close(); }
    const b = await ctx.open({ noStorage: true });
    let st;
    try {
      await b.advance(3000);
      await b.ev(`(heat = 1, true)`);
      const m = await b.ev("mile");
      await b.ev(`(alive && fail("Gate check."), true)`);
      await b.click("#again");
      await b.advance(1500);
      st = { moving: (await b.ev("mile")) > 0 && m > 0, alive: await b.ev("alive"), errors: b.errors().length };
    } finally { await b.close(); }
    const pass = gl.msg && gl.hud === "none" && gl.errors === 0 && st.moving && st.alive && st.errors === 0;
    return { pass, detail: `no WebGL: message shown ${gl.msg}, HUD hidden ${gl.hud === "none"}, ${gl.errors} errors; storage blocked: runs ${st.moving}, restarts ${st.alive}, ${st.errors} errors` };
  } },
  { id: "F19", name: "Sound: each event asks for its sound; mute works; blocked audio never errors", async run(p, ctx) {
    const miss = await need(p, ["sfxLog", "SFX"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await quietTrail(p);
    await p.ev("sfxLog.length = 0");
    await p.ev(`(mile = MushOrders.campsCrossed(lastPlantedMile, lastPlantedMile + 320)[0].mile - 0.05, true)`);
    await p.advance(1200);
    await keepWarm(p);
    await p.ev(`spawnPickup("tin", lane, -1)`);
    await p.advance(400);
    await keepWarm(p);
    await place(p, "log", 0, -1.2);
    await p.advance(300);
    await keepWarm(p);
    await p.ev(`notice({ kind: "rank", text: "Rank up · gate check" })`);
    const loopRunning = await p.ev("sfxLoopOn");
    await p.ev(`(alive && fail("Gate check."), true)`);
    const got = await p.ev(`sfxLog.map((s) => s.name)`);
    const want = ["bark", "crunch", "crash", "chime"];
    const missing = want.filter((n) => got.indexOf(n) === -1);
    const loopOn = loopRunning && !(await p.ev("sfxLoopOn"));
    await p.click("#again");
    await p.advance(100);
    await p.ev(`(settings.mute = false, toggleMute(), sfxLog.length = 0, true)`);
    await p.ev(`spawnPickup("tin", lane, -1)`);
    await p.advance(400);
    const muted = await p.ev(`sfxLog.filter((s) => s.played).length`);
    const files = ctx.readSource ? want.concat("bells").every((n) => /sfx\//.test(ctx.readSource("index.html") || "")) : false;
    // In a real browser, also check the five sound files themselves are served
    // (HTTP 200, audio/mpeg) and decode as audio. The play log alone only shows
    // that a sound was asked for, not that its file exists.
    let filesOk = true;
    let fileNote = "sound files not fetched (jsdom)";
    if (ctx.engine === "browser") {
      const served = await p.ev(`(async () => {
        const out = [];
        for (const n of ["bark", "bells", "crash", "crunch", "chime"]) {
          try {
            const res = await fetch(SFX[n]);
            const type = res.headers.get("content-type") || "";
            const buf = await res.arrayBuffer();
            let decoded = false;
            try { const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.decodeAudioData(buf.slice(0)); decoded = true; } catch (e) { decoded = false; }
            out.push({ n, status: res.status, type, bytes: buf.byteLength, decoded });
          } catch (e) { out.push({ n, status: 0, type: String(e.message), bytes: 0, decoded: false }); }
        }
        return out;
      })()`);
      const bad = served.filter((f) => f.status !== 200 || !/^audio\/mpeg\b/i.test(f.type) || !f.decoded);
      filesOk = bad.length === 0;
      fileNote = `sound files served 200 audio/mpeg and decoded: ${served.length - bad.length}/5` + (bad.length ? " (bad: " + bad.map((f) => `${f.n} ${f.status} ${f.type}${f.decoded ? "" : " undecoded"}`).join(", ") + ")" : "");
    }
    const pass = missing.length === 0 && loopOn && muted === 0 && p.errors().length === 0 && files && filesOk;
    return { pass, detail: `sounds asked for: ${[...new Set(got)].join(", ")}${missing.length ? " (missing " + missing.join(", ") + ")" : ""}; bells loop on while running and off after the fail ${loopOn}; sounds played while muted ${muted}; ${fileNote}; ${p.errors().length} errors` };
  } }
];
