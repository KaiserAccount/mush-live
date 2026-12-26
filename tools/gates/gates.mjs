// MUSH gate checks. Each gate gets a fresh page (fresh localStorage, fresh run).
// A check returns { pass, detail }. Gate 12 is Brandyn's to certify; this
// harness never runs or marks it.
//
// Where the definitions come from:
// - 6, 7, 9, 10: the BRA-193 red-gate commits (fix/red-gates-6-10-7-9).
// - 1-5, 8, 11: agreed with Brandyn on 2026-12-21 (no written spec existed in
//   KaiserAccount/mush or mush-live): 1 loads with zero errors, 2 controls
//   respond right away, 3 hits count once, 4 the score adds up, 5 game over and
//   restart work clean, 8 steady frame rate, 11 plays fine on a phone with touch.

import { FUN_GATES } from "./fun-gates.mjs";
import { SHIP_GATES } from "./ship-gates.mjs";

const PAYMENT = /stripe|paypal|braintree|squareup|checkout|payment|billing|\/charge/i;

export function classifyNet(net) {
  return { total: net.length, payment: net.filter((r) => PAYMENT.test(r.url) || r.method !== "GET").length };
}

const failNow = (p, why = "Gate check.") => p.ev(`(alive && fail(${JSON.stringify(why)}), alive)`);
// Clear the trail and stop new spawns so a check can place one obstacle itself.
const quietTrail = (p) => p.ev(`(obstacles.forEach((o) => { o.live = false; o.mesh.visible = false; }), spawnIn = 999, heat = 1, true)`);
// Put one obstacle of `kind` in the sled's lane, `z` ahead of the sled.
const place = (p, kind, z = -3) => p.ev(`(() => {
  const o = obstacles.find((x) => !x.live);
  fillObstacle(o, ${JSON.stringify(kind)});
  o.lane = laneX; o.mesh.position.set(laneX, 0, ${z}); o.mesh.visible = true; o.live = true; o.judged = false;
  return true;
})()`);
const toastCount = (p, re) => p.ev(`[...document.querySelectorAll("#toasts > *")].filter((t) => ${re}.test(t.textContent)).length`);
const swipe = (p, dx, dy) => p.ev(`(() => {
  const el = renderer.domElement;
  const ev = (type, x, y) => { const e = new Event(type, { bubbles: true }); e.changedTouches = [{ clientX: x, clientY: y }]; el.dispatchEvent(e); };
  ev("touchstart", 200, 400); ev("touchend", 200 + ${dx}, 400 + ${dy});
  return true;
})()`);
const visible = (p, sel) => p.ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return !!el && el.style.display !== "none"; })()`);

export const GATES = [
  { id: 1, name: "Loads with zero errors", async run(p) {
    const r0 = await p.ev(`({ mile, alive, overlay: document.getElementById("overlay").classList.contains("show") })`);
    await p.advance(20000);
    const r = await p.ev(`({
      mile, canvas: !!document.querySelector("canvas"),
      order: document.getElementById("order-line").textContent.trim(),
      hud: document.getElementById("mile").textContent
    })`);
    const errs = p.errors();
    const net = classifyNet(p.net());
    const pass = r0.alive && !r0.overlay && r.canvas && r.order.length > 0 && /mi · pin/.test(r.hud) && r.mile > r0.mile && errs.length === 0 && net.total === 0;
    return { pass, detail: `boots running with no fail card: ${r0.alive && !r0.overlay}; canvas ${r.canvas}; order "${r.order}"; mile ${(+r0.mile).toFixed(1)} -> ${(+r.mile).toFixed(1)} in 20 s; ${errs.length} page/console errors; ${net.total} off-site or non-GET requests (${net.payment} payment-like)` + (errs.length ? `; first error: ${errs[0].slice(0, 160)}` : "") };
  } },
  { id: "M", name: "3D models: every built GLB loads, no fallback", browserOnly: true, async run(p, ctx) {
    if (!ctx.models.length) return { skip: true, detail: "no built GLBs in mush/assets/models (run: npm --prefix tools install && node tools/build-models.mjs ./mush)" };
    const glb = p.glb();
    const bad = glb.filter((g) => g.status !== 200);
    const fallbacks = p.warnings().filter((w) => /model fallback/.test(w));
    const layer = await p.ev("typeof window.MushModels === 'object'");
    const pass = layer && bad.length === 0 && fallbacks.length === 0 && glb.length > 0;
    return { pass, detail: `${glb.length} GLB responses, ${bad.length} not 200, ${fallbacks.length} fallback warnings, model layer ${layer ? "on" : "off"}` };
  } },
  { id: 2, name: "Controls respond right away (within 100 ms)", async run(p) {
    await quietTrail(p);
    const got = {};
    const step = async (name, act, test) => { await act(); await p.advance(100); got[name] = await p.ev(test); await p.advance(700); await p.ev("heat = 1"); };
    await step("left key", () => p.key("ArrowLeft"), "lane === -1 && laneX < -0.5");
    await step("right key", () => p.key("ArrowRight"), "lane === 0 && laneX > -1.2");
    await step("jump key", () => p.key("ArrowUp"), "jumping > 0 && sled.position.y > 0.1");
    await step("slide key", () => p.key("ArrowDown"), "sliding > 0 && sled.scale.y < 1");
    await p.ev("dogObjs.forEach((d) => { d.hunger = 0.8; })");
    await step("biscuit key", () => p.key(" "), "dogObjs.slice(0, dogsUnlocked).some((d) => d.hunger <= 0.06)");
    await step("Gee button", () => p.click("#right"), "lane === 1 && laneX > 0.5");
    await step("Haw button", () => p.click("#left"), "lane === 0");
    await step("Jump button", () => p.click("#jump"), "jumping > 0");
    await step("Slide button", () => p.click("#slide"), "sliding > 0");
    await p.ev("dogObjs.forEach((d) => { d.hunger = 0.8; })");
    await step("Biscuit button", () => p.click("#biscuit"), "dogObjs.slice(0, dogsUnlocked).some((d) => d.hunger <= 0.06)");
    const bad = Object.entries(got).filter(([, v]) => !v).map(([k]) => k);
    return { pass: bad.length === 0, detail: `${Object.keys(got).length - bad.length}/${Object.keys(got).length} inputs moved the sled within 100 ms` + (bad.length ? `; no response: ${bad.join(", ")}` : "") };
  } },
  { id: 3, name: "Hits count once", async run(p) {
    // Each pass: clear trail, heat to 1, one obstacle 3 m ahead, 1.2 s of run.
    // The drop is compared with a pass that has no obstacle (normal cold drain).
    const pass1 = async (kind, act) => {
      await quietTrail(p);
      // Mark the hit toasts already on screen, then count only new ones. An older
      // hit toast can expire (removed after 2.4 s) during this pass, which made a
      // plain before/after count read -1 in real Chrome.
      await p.ev(`[...document.querySelectorAll("#toasts > *")].forEach((t) => { if (/missed|Branch\./.test(t.textContent)) t.dataset.gateSeen = "1"; })`);
      if (kind) await place(p, kind);
      if (act) await act();
      await p.advance(1200);
      const hits = await p.ev(`[...document.querySelectorAll("#toasts > *")].filter((t) => /missed|Branch\./.test(t.textContent) && !t.dataset.gateSeen).length`);
      return { drop: 1 - (await p.ev("heat")), hits };
    };
    const base = await pass1(null);
    const log = await pass1("log");
    const jumped = await pass1("log", () => p.key("ArrowUp"));
    const slid = await pass1("branch", () => p.key("ArrowDown"));
    const extra = (r) => r.drop - base.drop;
    const pass = log.hits === 1 && Math.abs(extra(log) - 0.22) < 0.03 && jumped.hits === 0 && Math.abs(extra(jumped)) < 0.03 && slid.hits === 0 && Math.abs(extra(slid)) < 0.03;
    const f = (r) => `${r.hits} hit${r.hits === 1 ? "" : "s"}, heat ${extra(r) >= 0 ? "-" : "+"}${Math.abs(extra(r)).toFixed(3)}`;
    return { pass, detail: `log not jumped: ${f(log)} (want 1 hit, -0.22); log jumped: ${f(jumped)}; branch slid under: ${f(slid)} (want 0 hits); normal drain ${base.drop.toFixed(3)} per pass` };
  } },
  { id: 4, name: "The score adds up (miles, pin, camps)", async run(p) {
    await quietTrail(p);
    const samples = [];
    for (let i = 0; i < 10; i++) { await p.advance(500); await p.ev("heat = 1"); samples.push(await p.ev(`[mile, pin, document.getElementById("mile").textContent]`)); }
    const grows = samples.every((s, i) => i === 0 || s[0] > samples[i - 1][0]);
    const hudTrue = samples.every(([m, pn, t]) => Math.abs(parseFloat(t) - m) <= 0.15 && new RegExp("pin " + Math.round(pn) + "$").test(t));
    // Cross the next camp: the pin moves to it and the HUD shows it.
    const camp = await p.ev(`(() => { const c = MushOrders.campsCrossed(pin, pin + 320)[0]; if (c) mile = c.mile - 0.05; return c ? { name: c.name, mile: c.mile } : null; })()`);
    await p.advance(1500);
    const after = await p.ev(`({ pin, hud: document.getElementById("mile").textContent })`);
    const pinned = camp && Math.abs(after.pin - camp.mile) < 0.01 && new RegExp("pin " + Math.round(camp.mile) + "$").test(after.hud);
    const pass = grows && hudTrue && pinned;
    return { pass, detail: `miles grow every sample: ${grows}; HUD matches mile and pin: ${hudTrue}; crossing ${camp ? camp.name + " (" + camp.mile + ")" : "no camp"} moved the pin to ${after.pin} (HUD "${after.hud}")` };
  } },
  { id: 5, name: "Game over and restart work clean", async run(p) {
    await quietTrail(p);
    await p.ev("heat = 0.1");
    await place(p, "log");
    await p.advance(1200);
    const over = await p.ev(`({ alive, card: document.getElementById("overlay").classList.contains("show"), mile, pin })`);
    await p.advance(1000);
    const frozen = await p.ev("mile");
    await p.click("#again");
    await p.advance(100);
    const fresh = await p.ev(`({
      alive, card: document.getElementById("overlay").classList.contains("show"), mile, pin, heat,
      live: obstacles.filter((o) => o.live).length,
      sat: dogObjs.slice(0, dogsUnlocked).filter((d) => d.sat).length
    })`);
    await p.advance(3000);
    const moving = await p.ev("mile");
    const pass = !over.alive && over.card && Math.abs(frozen - over.mile) < 0.001 &&
      fresh.alive && !fresh.card && Math.abs(fresh.mile - fresh.pin) < 0.2 && fresh.heat > 0.7 && fresh.live <= 1 && fresh.sat === 0 && moving > fresh.mile && p.errors().length === 0;
    return { pass, detail: `game over: card ${over.card}, sled stopped ${Math.abs(frozen - over.mile) < 0.001}; restart: card ${fresh.card ? "still up" : "gone"}, at pin ${Math.abs(fresh.mile - fresh.pin) < 0.2}, heat ${(+fresh.heat).toFixed(2)}, ${fresh.live} obstacles, ${fresh.sat} dogs sat, moving ${moving > fresh.mile}` };
  } },
  { id: 6, name: "Rail: Village light holds past mile 320 on every loop", async run(p) {
    const r = await p.ev(`(() => {
      const want = [320, 321, 330, 345, 640.5, 650, 665];
      const got = want.map((m) => [m, biomeAt(m).name]);
      const after = [360, 680].map((m) => [m, biomeAt(m).name]);
      let hud = null;
      if (typeof applyBiome === "function") { mile = 330; applyBiome(); hud = document.getElementById("biome").textContent; }
      return { got, after, hud };
    })()`);
    const held = r.got.filter(([, n]) => n === "Village").length;
    const reopened = r.after.every(([, n]) => n !== "Village");
    const hudOk = r.hud === null || /village/i.test(r.hud);
    return { pass: held === r.got.length && reopened && hudOk, detail: `${held}/${r.got.length} band miles show Village; after the band: ${r.after.map((a) => a[1]).join(", ")}; HUD at 330: ${r.hud}` };
  } },
  { id: 7, name: "Hitches: no free 'Hitch next dog'; hitch only from a camp plant; empty slots visible; wrong-slot dog looks back", async run(p, ctx) {
    // Constitution gate 7: "Empty slots visible. Camps open 4, then 6, then 8. Wrong-slot dog looks back."
    const inBrowser = ctx.engine === "browser";
    const slots = () => p.ev(`(() => {
      const box = document.getElementById("dogs");
      const shown = (el) => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity !== "" && Number(cs.opacity) === 0) return false;
        if (${inBrowser}) { const b = el.getBoundingClientRect(); if (b.width <= 0 || b.height <= 0) return false; }
        return true;
      };
      const list = [...document.querySelectorAll("#dogs .slot")];
      const empties = list.filter((s) => s.classList.contains("empty"));
      return {
        dogs: dogsUnlocked,
        boxShown: shown(box),
        empty: empties.map((s) => s.textContent.trim()),
        emptyShown: empties.every(shown)
      };
    })()`);
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    const boot = await slots();
    const bootWant = ["empty · River", "empty · River", "empty · Spruce", "empty · Spruce", "empty · Ridge", "empty · Ridge"];
    const bootOk = boot.dogs === 2 && boot.boxShown && boot.emptyShown && same(boot.empty, bootWant);

    // Camps open 4, then 6, then 8; empty camp-labeled slots shrink as camps plant.
    const steps = [];
    for (const [camp, wantDogs, wantEmpty] of [
      [1, 4, ["empty · Spruce", "empty · Spruce", "empty · Ridge", "empty · Ridge"]],
      [2, 6, ["empty · Ridge", "empty · Ridge"]],
      [3, 8, []]
    ]) {
      await p.ev(`(plantCamp(CAMPS[${camp}]), true)`);
      await p.advance(100);
      const s = await slots();
      steps.push({ dogs: s.dogs, empty: s.empty, ok: s.dogs === wantDogs && s.boxShown && s.emptyShown && same(s.empty, wantEmpty) });
    }
    const campsOk = steps.every((s) => s.ok);

    // Wrong-slot look-back over one full look-back cycle (LOOKBACK_EVERY seconds).
    await quietTrail(p);
    const look = await p.ev(`(() => ({
      wrong: ROSTER.map((r, i) => MushEconomy.SLOT_JOBS[i] !== r.job),
      every: MushEconomy.LOOKBACK_EVERY,
      names: ROSTER.map((r) => r.name)
    }))()`);
    const peakLook = look.wrong.map(() => 0);
    const peakYaw = look.wrong.map(() => 0);
    const span = Math.ceil((look.every + 0.5) * 1000 / 50);
    for (let t = 0; t < span; t++) {
      await p.advance(50);
      const s = await p.ev("dogObjs.map((d, i) => [i < dogsUnlocked && d.mesh.visible, d.look, d.mesh.rotation.y])");
      s.forEach(([vis, l, yaw], i) => {
        if (!vis) return;
        peakLook[i] = Math.max(peakLook[i], Math.abs(l));
        peakYaw[i] = Math.max(peakYaw[i], Math.abs(yaw));
      });
    }
    const wrongIdx = look.wrong.map((w, i) => (w ? i : -1)).filter((i) => i >= 0);
    const rightIdx = look.wrong.map((w, i) => (w ? -1 : i)).filter((i) => i >= 0);
    const wrongLook = wrongIdx.filter((i) => peakLook[i] > 0.5 && peakYaw[i] > 0.1);
    const rightStill = rightIdx.filter((i) => peakLook[i] === 0 && peakYaw[i] < 1e-6);
    const lookOk = wrongIdx.length > 0 && wrongLook.length === wrongIdx.length && rightStill.length === rightIdx.length;
    const lookDetail = `wrong-slot dogs look back ${wrongLook.length}/${wrongIdx.length} (${wrongIdx.map((i) => look.names[i]).join(", ")}); right-slot dogs stay straight ${rightStill.length}/${rightIdx.length}`;

    // Original checks: no free hitch button, and Mush from pin never adds a dog.
    await failNow(p);
    const r = await p.ev(`(() => ({
      hitchBtn: !!document.getElementById("hitch") || [...document.querySelectorAll("#overlay button")].some((b) => /hitch next dog/i.test(b.textContent)),
      dogs: dogsUnlocked,
      slotJobs: typeof MushEconomy === "object" && Array.isArray(MushEconomy.SLOT_JOBS)
    }))()`);
    await p.click("#again");
    await p.advance(200);
    const dogsAfter = await p.ev("dogsUnlocked");
    const baseOk = !r.hitchBtn && dogsAfter === r.dogs && r.slotJobs;
    const pass = baseOk && bootOk && campsOk && lookOk;
    return {
      pass,
      detail: `free hitch button ${r.hitchBtn ? "present" : "absent"}; dogs ${r.dogs} -> ${dogsAfter} after Mush from pin; slot jobs ${r.slotJobs ? "defined" : "missing"}`
        + `; boot: ${boot.dogs} dogs, empty slots [${boot.empty.join(", ")}]${bootOk ? "" : " (want 2 dogs and " + bootWant.join(", ") + ")"}${boot.emptyShown && boot.boxShown ? "" : ", some hidden"}`
        + `; camps: ${steps.map((s) => s.dogs + " dogs/" + s.empty.length + " empty" + (s.ok ? "" : " BAD")).join(", ")} (want 4/4, 6/2, 8/0)`
        + `; ${lookDetail}`
    };
  } },
  { id: 8, name: "Steady frame rate (60 s of play)", async run(p, ctx) {
    await p.ev(`(() => {
      const now = window.__realNow || (() => performance.now());
      window.__ft = [];
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = (cb) => raf((t) => { const a = now(); cb(t); window.__ft.push(now() - a); });
      return true;
    })()`);
    for (let i = 0; i < 60; i++) { await p.advance(1000); await p.ev("(alive ? (heat = 1) : resetRun(), true)"); }
    const ft = (await p.ev("window.__ft")).slice(60).sort((a, b) => a - b);
    const q = (x) => ft[Math.min(ft.length - 1, Math.floor(ft.length * x))] || 0;
    const p95 = q(0.95), max = ft[ft.length - 1] || 0;
    const perSec = ft.length / 59;
    const pass = ft.length > 0 && p95 < 4 && max < 16.7 && perSec > 55;
    return { pass, detail: `${ft.length} frames (${perSec.toFixed(0)}/s simulated); frame script time p50 ${q(0.5).toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, max ${max.toFixed(2)} ms (want p95 < 4, max < 16.7)` + (ctx.engine === "jsdom" ? "; jsdom: game script only, no GPU" : "") };
  } },
  { id: 9, name: "Stubs: six STUB buttons, mechanical effect, never charged", async run(p) {
    await failNow(p);
    const ids = await p.ev(`[...document.querySelectorAll("#stubs button")].filter((b) => /STUB/.test(b.textContent)).map((b) => b.id)`);
    const before = p.net().length;
    for (const id of ids) {
      await failNow(p);
      await p.click("#" + id);
      await p.advance(100);
    }
    const r = await p.ev(`(() => {
      const text = ["overlay", "toasts", "hud", "controls"].map((id) => (document.getElementById(id) || {}).textContent || "").join(" ");
      const q = localStorage.getItem("mush-queue-v1") || "";
      return {
        price: /[$€£]\\s?\\d/.test(text),
        cardField: !!document.querySelector("input[autocomplete^=cc], input[name*=card i], iframe"),
        stubEvents: (q.match(/"sku":"/g) || []).length,
        emptyOrders: (q.match(/"order":"","sku":"/g) || []).length
      };
    })()`);
    const netAdded = p.net().length - before;
    const pass = ids.length === 6 && !r.price && !r.cardField && netAdded === 0 && r.stubEvents >= 6 && r.emptyOrders === r.stubEvents;
    return { pass, detail: `${ids.length} STUB buttons; ${r.stubEvents} stub events (${r.emptyOrders} with empty order); price shown ${r.price}; card field ${r.cardField}; ${netAdded} requests while pressing` };
  } },
  { id: 10, name: "Continue cap: Call the dog back twice per run, then only Mush from pin", async run(p) {
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await p.advance(300);
      await failNow(p);
      const shown = await visible(p, "#callback");
      seen.push(shown);
      if (i < 2 && shown) { await p.click("#callback"); await p.advance(100); seen.push(await p.ev("alive")); }
    }
    const again = await visible(p, "#again");
    // seen: [shown1, alive1, shown2, alive2, shown3]
    const pass = seen.length === 5 && seen[0] && seen[1] && seen[2] && seen[3] && !seen[4] && again;
    return { pass, detail: `call-back offered/resumed: ${seen.map((v) => (v ? "y" : "n")).join(" ")} (want y y y y n); Mush from pin shown ${again}` };
  } },
  { id: 11, name: "Plays fine on a phone with touch", open: { mobile: true }, async run(p, ctx) {
    await quietTrail(p);
    const got = {};
    const step = async (name, act, test) => { await act(); await p.advance(100); got[name] = await p.ev(test); await p.advance(700); await p.ev("heat = 1"); };
    await step("swipe left", () => swipe(p, -80, 0), "lane === -1");
    await step("swipe right", () => swipe(p, 80, 0), "lane === 0");
    await step("swipe up", () => swipe(p, 0, -80), "jumping > 0");
    await step("swipe down", () => swipe(p, 0, 80), "sliding > 0");
    await step("tap Gee", () => p.click("#right"), "lane === 1");
    await step("tap Jump", () => p.click("#jump"), "jumping > 0");
    let layout = "layout not measured (jsdom)";
    let layoutOk = true;
    if (ctx.engine === "browser") {
      const l = await p.ev(`(() => {
        const ids = ["left", "right", "jump", "slide", "biscuit"];
        const boxes = ids.map((id) => document.getElementById(id).getBoundingClientRect());
        return {
          inView: boxes.every((b) => b.width > 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight),
          small: boxes.filter((b) => b.height < 40 || b.width < 40).length,
          sideScroll: document.documentElement.scrollWidth > innerWidth
        };
      })()`);
      layoutOk = l.inView && l.small === 0 && !l.sideScroll;
      layout = `390x844: buttons on screen ${l.inView}, ${l.small} buttons under 40 px, side scroll ${l.sideScroll}`;
      // Wave 4: pause button >= 44x44, every visible button >= 44x44, pause clear
      // of all 8 dog slots, and the NPC dialog / story card clear of the toast
      // stack and every visible toast while a burst of toasts is up.
      const views = [["390x844", p]];
      let desk = null;
      if (ctx.open) { desk = await ctx.open({}); views.push(["1280x800", desk]); }
      const extra = [];
      try {
        for (const [label, pg] of views) {
          await quietTrail(pg);
          await pg.ev(`(() => {
            while (dogsUnlocked < 8) hitch();
            renderDogs();
            showBanner("Trapper Ivar", "The ridge shoves. Lean into it, and keep your eyes on the lead dog.");
            for (let i = 0; i < 8; i++) toast("Burst toast " + (i + 1) + " · camp planted and dogs hitched");
            return true;
          })()`);
          await pg.advance(300);
          const m = await pg.ev(`(() => {
            const R = (el) => el.getBoundingClientRect();
            const vis = (el) => { const cs = getComputedStyle(el); const b = R(el); return cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0 && b.width > 0 && b.height > 0; };
            const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
            const pb = document.getElementById("pausebtn");
            const P = R(pb);
            const slots = [...document.querySelectorAll("#dogs .slot")];
            const pauseSlotHits = slots.filter((s) => hit(R(s), P)).map((s) => s.textContent.trim());
            const smallBtns = [...document.querySelectorAll("button")].filter((b) => vis(b) && (R(b).width < 44 || R(b).height < 44)).map((b) => (b.id || b.textContent.trim().slice(0, 16)) + " " + R(b).width.toFixed(0) + "x" + R(b).height.toFixed(0));
            const story = document.getElementById("story");
            const storyShown = story.classList.contains("show") && vis(story);
            const S = R(story);
            const toasts = document.getElementById("toasts");
            // Laid out (not capped / display:none) rather than opacity > 0: the toast
            // fade-in is a CSS animation on real time, which the paused fake clock
            // does not advance, so a fresh toast can still read opacity 0.
            const laid = (el) => { const cs = getComputedStyle(el); const b = R(el); return cs.display !== "none" && cs.visibility !== "hidden" && b.width > 0 && b.height > 0; };
            const shownToasts = [...toasts.children].filter(laid);
            const boxHits = shownToasts.length > 0 && hit(S, R(toasts));
            const toastHits = shownToasts.filter((t) => hit(S, R(t))).map((t) => t.textContent.trim().slice(0, 20));
            return {
              pauseVisible: vis(pb), pause: P.width.toFixed(0) + "x" + P.height.toFixed(0), pauseOk: P.width >= 44 && P.height >= 44,
              slots: slots.length, pauseSlotHits, smallBtns,
              storyShown, storyText: story.textContent.trim().slice(0, 30), domToasts: toasts.children.length, shownToasts: shownToasts.length,
              boxHits, toastHits, storyBottom: +S.bottom.toFixed(1), toastsTop: +R(toasts).top.toFixed(1)
            };
          })()`);
          const ok = m.pauseVisible && m.pauseOk && m.slots === 8 && m.pauseSlotHits.length === 0 && m.smallBtns.length === 0
            && m.storyShown && m.shownToasts >= 2 && !m.boxHits && m.toastHits.length === 0;
          if (!ok) layoutOk = false;
          extra.push(`${label}: pause ${m.pause} visible ${m.pauseVisible}; ${m.slots} slots, pause∩slots ${m.pauseSlotHits.length}; buttons <44px ${m.smallBtns.length ? m.smallBtns.join(",") : 0}; story shown ${m.storyShown}, ${m.shownToasts} visible toasts (${m.domToasts} in DOM); story∩toast box ${m.boxHits}, story∩toasts ${m.toastHits.length} (story bottom ${m.storyBottom}, toasts top ${m.toastsTop})`);
        }
      } finally { if (desk) await desk.close().catch(() => {}); }
      layout += "; " + extra.join("; ");
    }
    const bad = Object.entries(got).filter(([, v]) => !v).map(([k]) => k);
    return { pass: bad.length === 0 && layoutOk, detail: `${Object.keys(got).length - bad.length}/${Object.keys(got).length} touch inputs worked` + (bad.length ? ` (no response: ${bad.join(", ")})` : "") + `; ${layout}` };
  } },
  ...FUN_GATES,
  ...SHIP_GATES,
  { id: 12, owner: "Brandyn" }
];
