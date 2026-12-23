// node test/progress.test.js — score, streak, trail tasks and rank (mush/progress.js).
const assert = require("assert");
require("../mush/economy.js");
const P = require("../mush/progress.js");

// Streak multiplier: every 3 clean clears in a row adds 1, capped at x5.
assert.deepStrictEqual([0, 1, 2, 3, 5, 6, 12, 99].map(P.streakMult), [1, 1, 1, 2, 2, 3, 5, 5]);
assert.strictEqual(P.mult(0), 1);
assert.strictEqual(P.mult(3), 4);

// Six clean clears at rank 0: 25 x (1+1+2+2+2+3) = 275. A hit resets the streak.
{
  const p = P.fresh(), run = P.newRun();
  for (let i = 0; i < 6; i++) P.onClear(p, run, "log");
  assert.strictEqual(run.streak, 6);
  assert.strictEqual(run.clearPoints, 275);
  P.onHit(run);
  assert.strictEqual(run.streak, 0);
  assert.strictEqual(run.bestStreak, 6);
}

// First set is logs, bells, miles. Each task completes once; the set ranks up.
{
  const p = P.fresh(), run = P.newRun();
  assert.deepStrictEqual(p.tasks.map((t) => t.id), ["logs", "bells", "miles"]);
  let n = [];
  for (let i = 0; i < 8; i++) n = n.concat(P.onClear(p, run, "log").notices);
  assert.strictEqual(n.filter((x) => x.kind === "task").length, 1);
  assert.strictEqual(p.tasks[0].done, true);
  // A gap jump scores but is not a log.
  P.onClear(p, run, "gap");
  assert.strictEqual(p.tasks[0].count, 5);
  for (let i = 0; i < 10; i++) n = n.concat(P.onBell(p, run).notices);
  assert.strictEqual(p.rank, 0);
  n = n.concat(P.onMiles(p, run, 15.2));
  assert.strictEqual(n.filter((x) => x.kind === "task").length, 3);
  assert.strictEqual(n.filter((x) => x.kind === "rank").length, 1);
  assert.strictEqual(p.rank, 1);
  assert.deepStrictEqual(p.tasks.map((t) => t.id), ["branches", "feeds", "streak"]);
  // Targets grow 20% per rank: branches 4 -> 5 at rank 1.
  assert.strictEqual(p.tasks[0].target, 5);
  // Rank 1 doubles points.
  const r2 = P.newRun();
  assert.strictEqual(P.onBell(p, r2).points, 20);
}

// "One run" tasks take the best value in a run, not a sum across runs.
{
  const p = P.normalize({ rank: 0, set: 1, tasks: [] });
  const a = P.newRun();
  for (let i = 0; i < 4; i++) P.onClear(p, a, "log");
  P.onHit(a);
  for (let i = 0; i < 4; i++) P.onClear(p, a, "log");
  assert.strictEqual(p.tasks[2].id, "streak");
  assert.strictEqual(p.tasks[2].count, 4);
  assert.strictEqual(p.tasks[2].done, false);
}

// Best score and the journal.
{
  const p = P.fresh(), run = P.newRun();
  run.score = 412.7;
  assert.strictEqual(P.endRun(p, run), true);
  assert.strictEqual(p.best, 412);
  assert.strictEqual(P.endRun(p, run), false);
  assert.strictEqual(P.addJournal(p, "Yard"), true);
  assert.strictEqual(P.addJournal(p, "Yard"), false);
}

// normalize keeps a saved game and rejects junk.
{
  const saved = JSON.parse(JSON.stringify(P.fresh()));
  saved.tasks[0].count = 3;
  saved.best = 900;
  saved.journal = ["Yard", 7, "River Ice"];
  const p = P.normalize(saved);
  assert.strictEqual(p.tasks[0].count, 3);
  assert.strictEqual(p.best, 900);
  assert.deepStrictEqual(p.journal, ["Yard", "River Ice"]);
  assert.deepStrictEqual(P.normalize("junk"), P.fresh());
  assert.strictEqual(P.normalize({ rank: 99 }).rank, P.RANKS.length - 1);
  // A saved task list from another set is redealt, not trusted.
  const q = P.normalize({ set: 0, tasks: [{ id: "tins", count: 9 }, {}, {}] });
  assert.strictEqual(q.tasks[0].id, "logs");
  assert.strictEqual(q.tasks[0].count, 0);
}

console.log("progress tests ok");
