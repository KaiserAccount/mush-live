// MUSH fun gates (F1-F10). Pass/fail checks for the game-loop features in the
// design doc "Mush game design: what makes it fun, and what we build next"
// (2026-12-21). They were written before the features were built, so each one
// failed on the old build and passes on the new one. Same page API as gates.mjs.

const quietTrail = (p) => p.ev(`(obstacles.forEach((o) => { o.live = false; o.mesh.visible = false; }), (typeof pickups !== "undefined" && pickups.forEach((k) => { k.live = false; k.mesh.visible = false; })), spawnIn = 999, (typeof pickupIn !== "undefined" && (pickupIn = 999)), heat = 1, true)`);
const place = (p, kind, z = -3) => p.ev(`(() => {
  const o = obstacles.find((x) => !x.live);
  fillObstacle(o, ${JSON.stringify(kind)});
  o.lane = laneX; o.mesh.position.set(laneX, 0, ${z}); o.mesh.visible = true; o.live = true; o.judged = false;
  return true;
})()`);
const toastCount = (p, re) => p.ev(`[...document.querySelectorAll("#toasts > *")].filter((t) => ${re}.test(t.textContent)).length`);
const keepWarm = (p) => p.ev(`(heat = 1, dogObjs.forEach((d) => { d.hunger = Math.min(d.hunger, 0.3); }), true)`);
const crossNextCamp = async (p) => {
  const c = await p.ev(`(() => { const c = MushOrders.campsCrossed(lastPlantedMile, lastPlantedMile + 320)[0]; mile = c.mile - 0.05; return { name: c.name, mile: c.mile }; })()`);
  await p.advance(1500);
  await keepWarm(p);
  return c;
};
const failNow = (p) => p.ev(`(alive && fail("Gate check."), alive)`);
const has = (p, name) => p.ev(`typeof ${name} !== "undefined"`);
const need = async (p, names) => {
  const missing = [];
  for (const n of names) if (!(await has(p, n))) missing.push(n);
  return missing;
};

export const FUN_GATES = [
  { id: "F1", name: "Biscuit bag: 6 to start, camps refill 3", async run(p) {
    const miss = await need(p, ["bag"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await quietTrail(p);
    const start = await p.ev("bag");
    const before = await toastCount(p, "/caught it/");
    for (let i = 0; i < 10; i++) { await p.ev("dogObjs.forEach((d) => { d.hunger = 0.8; })"); await p.key(" "); await p.advance(100); await p.ev("heat = 1"); }
    const thrown = (await toastCount(p, "/caught it/")) - before;
    const empty = await p.ev("bag");
    await crossNextCamp(p);
    const refilled = await p.ev("bag");
    const pass = start === 6 && thrown === 6 && empty === 0 && refilled === 3;
    return { pass, detail: `bag at start ${start} (want 6); 10 presses threw ${thrown} (want 6), bag ${empty}; after the next camp bag ${refilled} (want 3)` };
  } },
  { id: "F2", name: "Score and streak: 6 clean jumps = streak 6, 275 clear points; a hit resets", async run(p) {
    const miss = await need(p, ["runStats", "MushProgress"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await quietTrail(p);
    for (let i = 0; i < 6; i++) {
      await place(p, "log");
      await p.key("ArrowUp");
      await p.advance(1200);
      await keepWarm(p);
    }
    const mid = await p.ev(`({ streak: runStats.streak, pts: runStats.clearPoints, rank: prog.rank })`);
    await place(p, "log");
    await p.advance(1200);
    await keepWarm(p);
    const after = await p.ev(`({ streak: runStats.streak, pts: runStats.clearPoints, score: runStats.score, hud: (document.getElementById("score") || {}).textContent || "" })`);
    const hudOk = parseInt(after.hud.replace(/[^0-9]/g, ""), 10) === Math.floor(after.score);
    const pass = mid.rank === 0 && mid.streak === 6 && mid.pts === 275 && after.streak === 0 && after.pts === 275 && hudOk;
    return { pass, detail: `after 6 clean jumps: streak ${mid.streak} (want 6), clear points ${mid.pts} (want 275 at rank ${mid.rank}); after one hit: streak ${after.streak} (want 0), clear points ${after.pts} (want 275); HUD "${after.hud}" matches score ${Math.floor(after.score)}: ${hudOk}` };
  } },
  { id: "F3", name: "Trail tasks: 3 shown, each completes once, a full set ranks up and saves", async run(p) {
    const miss = await need(p, ["prog", "spawnPickup", "noticeLog"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    const first = await p.ev(`prog.tasks.map((t) => t.id)`);
    await failNow(p);
    const shown = await p.ev(`document.querySelectorAll("#tasks li").length`);
    await p.click("#again");
    await p.advance(200);
    await quietTrail(p);
    const doneToasts = () => p.ev(`noticeLog.filter((n) => n.kind === "task" && /logs/.test(n.text)).length`);
    const t0 = await doneToasts();
    for (let i = 0; i < 8; i++) { await place(p, "log"); await p.key("ArrowUp"); await p.advance(1200); await keepWarm(p); }
    const oneDone = await p.ev(`prog.tasks[0].done`);
    const toastsAfterJumps = (await doneToasts()) - t0;
    for (let i = 0; i < 10; i++) { await p.ev(`spawnPickup("bell", lane, -2.5)`); await p.advance(800); await keepWarm(p); }
    const rankBefore = await p.ev("prog.rank");
    await p.ev(`(spawnIn = 999, true)`);
    for (let i = 0; i < 20; i++) { await p.advance(1000); await keepWarm(p); if (await p.ev("prog.rank") > rankBefore) break; }
    const r = await p.ev(`({ rank: prog.rank, ids: prog.tasks.map((t) => t.id), saved: (JSON.parse(localStorage.getItem("mush-progress-v1") || "{}").rank) })`);
    const rankToasts = await p.ev(`noticeLog.filter((n) => n.kind === "rank").length`);
    const allDone = await p.ev(`noticeLog.filter((n) => n.kind === "task").length`);
    const newSet = r.ids.length === 3 && r.ids.join() !== first.join();
    const pass = first.length === 3 && shown === 3 && oneDone === true && toastsAfterJumps === 1 && allDone === 3 && r.rank === 1 && r.saved === 1 && newSet && rankToasts === 1;
    return { pass, detail: `first set ${first.join(", ")}; card shows ${shown} tasks; 8 log jumps finished task 1: ${oneDone}, with ${toastsAfterJumps} done notice for it (want 1); ${allDone} task notices in all (want 3, one each); full set: rank ${rankBefore} -> ${r.rank}, saved rank ${r.saved}, ${rankToasts} rank-up toast, new set ${r.ids.join(", ")}` };
  } },
  { id: "F4", name: "Pacing: 3 s warm-up, waves of at most 7, rest blocks", async run(p) {
    const miss = await need(p, ["spawnLog", "runClock"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    for (let i = 0; i < 90; i++) { await p.advance(1000); await p.ev("(alive ? (heat = 1, dogObjs.forEach((d) => { d.hunger = 0.2; })) : resetRun(), true)"); }
    const log = await p.ev(`spawnLog.filter((e) => e.kind === "obstacle").map((e) => [e.run, e.t])`);
    const byRun = {};
    log.forEach(([r, t]) => { (byRun[r] = byRun[r] || []).push(t); });
    let firstMin = Infinity, maxWave = 0, rests = 0;
    Object.values(byRun).forEach((ts) => {
      firstMin = Math.min(firstMin, ts[0]);
      let wave = 1;
      for (let i = 1; i < ts.length; i++) {
        if (ts[i] - ts[i - 1] >= 2) { rests++; wave = 1; } else { wave++; maxWave = Math.max(maxWave, wave); }
      }
      maxWave = Math.max(maxWave, wave);
    });
    const pass = log.length > 20 && firstMin >= 3 && maxWave <= 7 && rests >= 3;
    return { pass, detail: `${log.length} obstacles over ${Object.keys(byRun).length} run(s); earliest obstacle ${firstMin.toFixed(2)} s into a run (want >= 3); longest wave ${maxWave} (want <= 7); ${rests} rest blocks of 2 s or more (want >= 3)` };
  } },
  { id: "F5", name: "Pickups: a bell in your lane counts once, other lanes don't; a tin adds 2 biscuits", async run(p) {
    const miss = await need(p, ["spawnPickup", "pickups", "bag", "runStats"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await quietTrail(p);
    const s0 = await p.ev(`({ bells: runStats.bells, pts: runStats.bellPoints })`);
    await p.ev(`spawnPickup("bell", lane, -2.5)`);
    await p.advance(1000);
    const s1 = await p.ev(`({ bells: runStats.bells, pts: runStats.bellPoints, live: pickups.filter((k) => k.live).length })`);
    await p.ev(`spawnPickup("bell", lane === 1 ? -1 : 1, -2.5)`);
    await p.advance(1000);
    const s2 = await p.ev(`({ bells: runStats.bells })`);
    await p.ev("bag = 2");
    await p.ev(`spawnPickup("tin", lane, -2.5)`);
    await p.advance(1000);
    const b = await p.ev("bag");
    const bellPts = s1.pts - s0.pts;
    const pass = s1.bells - s0.bells === 1 && bellPts === 10 && s1.live === 0 && s2.bells === s1.bells && b === 4;
    return { pass, detail: `own-lane bell: +${s1.bells - s0.bells} bell, +${bellPts} bell points (want 10 at rank 0), ${s1.live} still live; other-lane bell: +${s2.bells - s1.bells}; tin: bag 2 -> ${b} (want 4)` };
  } },
  { id: "F6", name: "Story: each camp's beat shows once, the sled keeps moving, journal lists all 6", async run(p) {
    const miss = await need(p, ["prog", "STORY"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    const story = () => p.ev(`(document.getElementById("story") || {}).textContent || ""`);
    const seen = [];
    const yard = await story();
    seen.push(/General/.test(yard));
    let moving = true;
    for (let i = 0; i < 5; i++) {
      const c = await crossNextCamp(p);
      const txt = await story();
      const m0 = await p.ev("mile");
      await p.advance(500);
      await keepWarm(p);
      moving = moving && (await p.ev("alive && mile > " + m0));
      seen.push(await p.ev(`STORY.find((s) => s.camp === ${JSON.stringify(c.name)}) ? ${JSON.stringify(txt)}.indexOf(STORY.find((s) => s.camp === ${JSON.stringify(c.name)}).speaker) !== -1 : false`));
    }
    const journal = await p.ev("prog.journal.length");
    // Second time past River Ice (loop 2): no beat again.
    await p.advance(6000);
    await keepWarm(p);
    await p.ev(`(lastPlantedMile = 355, pin = 355, mile = 359.95, true)`);
    await p.advance(1500);
    const again = await story();
    const journal2 = await p.ev("prog.journal.length");
    const cardList = await (async () => { await failNow(p); return p.ev(`document.querySelectorAll("#journal li").length`); })();
    // Loop 2 has chapter 2 beats (gate F13); chapter 1 beats never repeat.
    const pass = seen.every(Boolean) && moving && journal === 6 && journal2 === 7 && again.indexOf("Ice sings") === -1 && cardList === journal2;
    return { pass, detail: `beats shown with the right speaker: ${seen.map((v) => (v ? "y" : "n")).join(" ")} (Yard, then 5 camps); sled kept moving during beats: ${moving}; journal ${journal} (want 6); second River Ice: chapter 1 beat repeated ${again.indexOf("Ice sings") !== -1}, journal ${journal2} (want 7 with chapter 2); card journal shows ${cardList}` };
  } },
  { id: "F7", name: "Feedback: a hit shakes and settles in 0.6 s; pop-ups never pile past 12", async run(p) {
    const miss = await need(p, ["shake"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await quietTrail(p);
    await place(p, "log", -1.2);
    await p.advance(200);
    const hit = await p.ev("shake");
    await p.advance(600);
    const settled = await p.ev("shake");
    await keepWarm(p);
    let maxPops = 0;
    for (let i = 0; i < 30; i++) {
      await p.ev(`(spawnPickup("bell", lane, -0.6), true)`);
      await p.advance(50);
      maxPops = Math.max(maxPops, await p.ev(`document.querySelectorAll(".pop").length`));
      await keepWarm(p);
    }
    await p.advance(2000);
    const left = await p.ev(`document.querySelectorAll(".pop").length`);
    const pass = hit > 0 && settled === 0 && maxPops > 0 && maxPops <= 12 && left === 0;
    return { pass, detail: `shake right after the hit ${(+hit).toFixed(2)}, 0.6 s later ${(+settled).toFixed(2)} (want 0); most pop-ups on screen ${maxPops} (want 1-12); ${left} left after 2 s` };
  } },
  { id: "F8", name: "Run summary on the card; Mush from pin starts clean", async run(p) {
    const miss = await need(p, ["runStats", "prog", "bag"]);
    if (miss.length) return { pass: false, detail: "not built: " + miss.join(", ") };
    await p.advance(8000);
    await keepWarm(p);
    await p.ev(`(spawnPickup("bell", lane, -1), true)`);
    await p.advance(800);
    await p.ev("bag = 1");
    await failNow(p);
    const card = await p.ev(`(() => {
      const t = (id) => (document.getElementById(id) || {}).textContent || "";
      return { sum: t("summary"), score: Math.floor(runStats.score), best: Math.floor(prog.best), bells: runStats.bells, rank: MushProgress.rankName(prog.rank), tasks: document.querySelectorAll("#tasks li").length };
    })()`);
    const num = (n) => card.sum.indexOf(String(n)) !== -1;
    const shows = card.score > 0 && num(card.score) && num(card.best) && /bell/i.test(card.sum) && card.sum.indexOf(card.rank) !== -1 && card.tasks === 3;
    await p.click("#again");
    await p.advance(100);
    const fresh = await p.ev(`({ score: runStats.score, streak: runStats.streak, bells: runStats.bells, bag, alive })`);
    const clean = fresh.alive && fresh.score < 5 && fresh.streak === 0 && fresh.bells === 0 && fresh.bag === 6;
    return { pass: shows && clean, detail: `card: "${card.sum.replace(/\s+/g, " ").slice(0, 120)}" (score ${card.score}, best ${card.best}, rank ${card.rank}, ${card.tasks} tasks): ${shows}; new run score ${(+fresh.score).toFixed(1)}, streak ${fresh.streak}, bells ${fresh.bells}, bag ${fresh.bag}: ${clean}` };
  } },
  { id: "F9", name: "Kennel: 8 dogs with name, job and personality; hitch toast uses it", async run(p) {
    const bios = await p.ev(`ROSTER.filter((d) => d.name && d.job && typeof d.bio === "string" && d.bio.length > 12).length`);
    await failNow(p);
    const kennel = await p.ev(`[...document.querySelectorAll("#kennel li")].map((li) => li.textContent)`);
    const named = await p.ev(`ROSTER.every((d) => [...document.querySelectorAll("#kennel li")].some((li) => li.textContent.indexOf(d.name) !== -1 && (!d.bio || li.textContent.indexOf(d.bio) !== -1)))`);
    await p.click("#again");
    await p.advance(200);
    await quietTrail(p);
    await crossNextCamp(p);
    const hitchToast = await p.ev(`[...document.querySelectorAll("#toasts > *")].some((t) => /hitched/.test(t.textContent) && ROSTER.some((d) => d.bio && t.textContent.indexOf(d.bio) !== -1))`);
    const pass = bios === 8 && kennel.length === 8 && named && hitchToast;
    return { pass, detail: `${bios}/8 dogs have a bio; kennel on the card lists ${kennel.length} with name and bio: ${named}; hitch toast quotes the dog: ${hitchToast}` };
  } },
  { id: "F10", name: "Fair play: progress never reads the clock or a price", async run(p, ctx) {
    const src = ctx.readSource ? ctx.readSource("progress.js") : null;
    if (src === null) return { pass: false, detail: "not built: mush/progress.js" };
    const clock = /Date\.now|new Date|performance\.now|setTimeout|setInterval/.test(src);
    const money = /price|\$\s?\d|purchase|checkout|currency/i.test(src);
    return { pass: !clock && !money, detail: `progress.js reads the clock: ${clock}; mentions prices or purchases: ${money}` };
  } }
];
