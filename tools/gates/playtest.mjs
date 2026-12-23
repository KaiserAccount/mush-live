// Bot play-test (local only). Plays the real game in jsdom for N sim minutes and prints
// fails, scores, rank and causes. Used to tune the warmth economy on 2026-12-21.
// Usage: node tools/gates/playtest.mjs <repo> <missRate 0..1> <minutes>
// Bot play-test using the gate harness jsdom engine. node bot.mjs <repo> <missRate> <minutes>
import path from "node:path";
const repo = process.argv[2], miss = +process.argv[3], minutes = +process.argv[4] || 10;
const { stage, unstage } = await import(path.join(repo, "tools/gates/stage.mjs"));
const eng = await import(path.join(repo, "tools/gates/engines/jsdom.mjs"));
const st = stage(repo);
const app = await eng.start(st);
const p = await app.open({});
await p.ev(`window.__bot = { fails: 0, runs: 1, scores: [], empty: 0, miss: ${miss} }; true`);
const steps = minutes * 1200;
for (let i = 0; i < steps; i++) {
  await p.advance(50);
  await p.ev(`(() => {
    const B = window.__bot; if (!B.hooked) { B.hooked = true; B.hits = 0; B.sits = 0; const oh = MushProgress.onHit; B.hk = {}; MushProgress.onHit = (r) => { B.hits++; const o = obstacles.filter((x) => x.judged).sort((a,b)=>Math.abs(a.mesh.position.z)-Math.abs(b.mesh.position.z))[0]; const k = (o? o.kind : "?") + (jumping>0?"/air":"") + (sliding>0?"/slide":"") + "/" + biomeAt(mile).name; B.hk[k]=(B.hk[k]||0)+1; return oh(r); }; B.reasons = {}; const of = fail; window.__of = of; }
    if (!alive) { const c = document.getElementById("over-copy").textContent.split(".")[0]; B.reasons[c] = (B.reasons[c]||0)+1; B.fails++; B.scores.push(Math.floor(runStats.score)); B.runs++; if (MushOrders.continuesLeft(run) > 0 && Math.random() < 0.5) callBack(); else resetRun(); return; }
    obstacles.forEach((o) => { if (o.mesh.position.z < -20) { o.__seen = false; o.__skill = undefined; } });
    const ahead = obstacles.filter((o) => o.live && !o.judged && o.mesh.position.z < -0.3 && o.mesh.position.z > -8).sort((a, b) => b.mesh.position.z - a.mesh.position.z);
    const mine = ahead.find((o) => Math.abs(o.mesh.position.x - laneX) < 0.95 && !o.__seen);
    if (mine && mine.mesh.position.z > -Math.max(2.2, speed * 0.16) && !mine.__seen) {
      if (mine.__skill === undefined) mine.__skill = Math.random() >= B.miss;
      if (mine.__skill) { if (mine.kind === "branch") { sliding = 0.45; mine.__seen = true; } else { tryJump(); if (jumping > 0 && jumping < 0.1) mine.__seen = true; } } else mine.__seen = true;
    } else if (!mine) {
      const want = pickups.filter((k) => k.live && k.mesh.position.z < -2 && k.mesh.position.z > -14).sort((a, b) => b.mesh.position.z - a.mesh.position.z)[0];
      if (want && Math.random() < 0.6) { const l = Math.round(want.mesh.position.x / 1.7); if (!ahead.some((o) => Math.abs(o.mesh.position.x - l * 1.7) < 0.95)) lane = l; }
    }
    const h = dogObjs.slice(0, dogsUnlocked).some((d) => !d.sat && d.hunger > 0.75) || (heat < 0.4 && bag > 0);
    if (h) { if (bag <= 0) B.empty++; throwBiscuit(); }
  })()`);
}
const r = await p.ev(`({ ...window.__bot, hits: window.__bot.hits, hk: window.__bot.hk, reasons: window.__bot.reasons, mile: Math.floor(mile), best: prog.best, rank: prog.rank, rankName: MushProgress.rankName(prog.rank), tasksSet: prog.set, tasks: prog.tasks, rs: runStats, journal: prog.journal.length, bag, dogs: dogsUnlocked })`);
const sc = r.scores;
console.log(JSON.stringify({ miss, minutes, fails: r.fails, avgScore: sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : null, best: r.best, rank: r.rankName, setsDone: r.tasksSet, tasks: r.tasks, rs: r.rs, journal: r.journal, emptyBagHungry: r.empty, mileNow: r.mile, hits: r.hits, hk: r.hk, reasons: r.reasons, errors: p.errors().length }));
await app.close(); unstage(st);
