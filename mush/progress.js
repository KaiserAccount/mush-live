// MUSH progression: score, streak, trail tasks and musher rank.
// Pure logic, no DOM, no network, no clock, nothing sold. index.html owns the
// screen and localStorage; this module only changes the objects it is handed
// and returns notices ({ kind, text }) for the game to show.
// Loaded after economy.js. Also loadable from node (tests).
(function (root) {
  var RANKS = ["Greenhorn", "Yard Hand", "Trail Hand", "Musher", "Lead Musher", "Lamp Keeper", "Legend of the Line"];
  var POINTS = { mile: 10, clear: 25, bell: 10 };
  var STREAK_STEP = 3;   // every 3 clean clears in a row adds 1 to the streak multiplier
  var STREAK_MAX = 5;
  var MULT_MAX = 10;

  // Each task counts one stat. "add" stats count up while the task is dealt;
  // "max" stats are a best-in-one-run value.
  var TASKS = {
    logs: { stat: "logs", mode: "add", base: 5, text: function (n) { return "Jump " + n + " logs"; } },
    bells: { stat: "bells", mode: "add", base: 10, text: function (n) { return "Ring " + n + " bells"; } },
    miles: { stat: "runMiles", mode: "max", base: 15, text: function (n) { return "Run " + n + " miles in one run"; } },
    branches: { stat: "branches", mode: "add", base: 4, text: function (n) { return "Slide under " + n + " branches"; } },
    feeds: { stat: "feeds", mode: "add", base: 5, text: function (n) { return "Feed " + n + " hungry dogs"; } },
    streak: { stat: "streak", mode: "max", base: 6, text: function (n) { return "Reach a streak of " + n; } },
    camps: { stat: "camps", mode: "add", base: 2, text: function (n) { return "Plant " + n + " camps"; } },
    tins: { stat: "tins", mode: "add", base: 3, text: function (n) { return "Grab " + n + " biscuit tins"; } },
    deliver: { stat: "delivers", mode: "add", base: 1, text: function (n) { return n === 1 ? "Deliver an order" : "Deliver " + n + " orders"; } }
  };
  var SETS = [
    ["logs", "bells", "miles"],
    ["branches", "feeds", "streak"],
    ["camps", "tins", "bells"],
    ["deliver", "logs", "streak"],
    ["miles", "feeds", "branches"],
    ["tins", "camps", "logs"]
  ];

  function rankName(rank) { return RANKS[Math.max(0, Math.min(RANKS.length - 1, rank | 0))]; }
  function mult(rank) { return Math.min(MULT_MAX, 1 + Math.max(0, rank | 0)); }
  function streakMult(streak) { return Math.min(STREAK_MAX, 1 + Math.floor((streak | 0) / STREAK_STEP)); }

  // Targets grow 20% per rank, so the same task asks a little more each time.
  function deal(set, rank) {
    var ids = SETS[set % SETS.length];
    var scale = 1 + 0.2 * Math.max(0, rank | 0);
    return ids.map(function (id) {
      return { id: id, target: Math.max(1, Math.round(TASKS[id].base * scale)), count: 0, done: false };
    });
  }
  function taskText(t) { return TASKS[t.id] ? TASKS[t.id].text(t.target) : t.id; }

  function fresh() {
    return { v: 1, rank: 0, set: 0, tasks: deal(0, 0), best: 0, bellsTotal: 0, journal: [] };
  }
  function normalize(raw) {
    var p = fresh();
    if (!raw || typeof raw !== "object") return p;
    var n = function (x) { x = Number(x); return isFinite(x) && x > 0 ? x : 0; };
    p.rank = Math.min(RANKS.length - 1, Math.floor(n(raw.rank)));
    p.set = Math.floor(n(raw.set));
    p.best = n(raw.best);
    p.bellsTotal = Math.floor(n(raw.bellsTotal));
    p.journal = Array.isArray(raw.journal) ? raw.journal.filter(function (c) { return typeof c === "string"; }).slice(0, 64) : [];
    var dealt = deal(p.set, p.rank);
    if (Array.isArray(raw.tasks) && raw.tasks.length === 3) {
      p.tasks = dealt.map(function (t, i) {
        var r = raw.tasks[i] || {};
        if (r.id !== t.id) return t;
        var count = Math.min(t.target, n(r.count));
        return { id: t.id, target: t.target, count: count, done: r.done === true || count >= t.target };
      });
    } else p.tasks = dealt;
    return p;
  }

  function newRun() {
    return { score: 0, streak: 0, bestStreak: 0, clears: 0, clearPoints: 0, bells: 0, bellPoints: 0, tins: 0, miles: 0, camps: 0 };
  }

  // Count `value` toward every open task on `stat`. Returns notices.
  function count(p, stat, value) {
    var out = [];
    p.tasks.forEach(function (t) {
      var def = TASKS[t.id];
      if (t.done || !def || def.stat !== stat) return;
      t.count = def.mode === "max" ? Math.max(t.count, value) : t.count + value;
      if (t.count >= t.target) {
        t.count = t.target;
        t.done = true;
        out.push({ kind: "task", text: "Task done · " + taskText(t) });
      }
    });
    if (out.length && p.tasks.every(function (t) { return t.done; })) {
      if (p.rank < RANKS.length - 1) p.rank += 1;
      p.set += 1;
      p.tasks = deal(p.set, p.rank);
      out.push({ kind: "rank", text: "Rank up · " + rankName(p.rank) + " · score x" + mult(p.rank) });
    }
    return out;
  }

  function onMiles(p, run, d) {
    if (!(d > 0)) return [];
    run.miles += d;
    run.score += d * POINTS.mile * mult(p.rank);
    return count(p, "runMiles", Math.floor(run.miles));
  }
  // A clean clear: a log or gap jumped, or a branch slid under.
  function onClear(p, run, kind) {
    run.streak += 1;
    run.clears += 1;
    if (run.streak > run.bestStreak) run.bestStreak = run.streak;
    var pts = POINTS.clear * streakMult(run.streak) * mult(p.rank);
    run.clearPoints += pts;
    run.score += pts;
    var out = count(p, kind === "branch" ? "branches" : kind === "log" ? "logs" : "gaps", 1);
    return { points: pts, notices: out.concat(count(p, "streak", run.streak)) };
  }
  function onHit(run) { run.streak = 0; }
  function onBell(p, run) {
    var pts = POINTS.bell * mult(p.rank);
    run.bells += 1;
    run.bellPoints += pts;
    run.score += pts;
    p.bellsTotal += 1;
    return { points: pts, notices: count(p, "bells", 1) };
  }
  function onTin(p, run) { run.tins += 1; return count(p, "tins", 1); }
  function onFeed(p, wasHungry) { return wasHungry ? count(p, "feeds", 1) : []; }
  function onCamp(p, run) { run.camps += 1; return count(p, "camps", 1); }
  function onDeliver(p) { return count(p, "delivers", 1); }
  function endRun(p, run) {
    var s = Math.floor(run.score);
    var isBest = s > p.best;
    if (isBest) p.best = s;
    return isBest;
  }
  // True the first time a camp's story beat is reached.
  function addJournal(p, camp) {
    if (p.journal.indexOf(camp) !== -1) return false;
    p.journal.push(camp);
    return true;
  }

  var M = {
    RANKS: RANKS, TASKS: TASKS, SETS: SETS, POINTS: POINTS,
    rankName: rankName, mult: mult, streakMult: streakMult, deal: deal, taskText: taskText,
    fresh: fresh, normalize: normalize, newRun: newRun, count: count,
    onMiles: onMiles, onClear: onClear, onHit: onHit, onBell: onBell, onTin: onTin,
    onFeed: onFeed, onCamp: onCamp, onDeliver: onDeliver, endRun: endRun, addJournal: addJournal
  };
  root.MushProgress = M;
  if (typeof module !== "undefined" && module.exports) module.exports = M;
})(typeof window !== "undefined" ? window : global);
