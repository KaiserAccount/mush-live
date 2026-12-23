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
      const before = await toastCount(p, "/missed|Branch\\./");
      if (kind) await place(p, kind);
      if (act) await act();
      await p.advance(1200);
      return { drop: 1 - (await p.ev("heat")), hits: (await toastCount(p, "/missed|Branch\\./")) - before };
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
  { id: 7, name: "Hitches: no free 'Hitch next dog'; hitch only from a camp plant", async run(p) {
    await failNow(p);
    const r = await p.ev(`(() => ({
      hitchBtn: !!document.getElementById("hitch") || [...document.querySelectorAll("#overlay button")].some((b) => /hitch next dog/i.test(b.textContent)),
      dogs: dogsUnlocked,
      slotJobs: typeof MushEconomy === "object" && Array.isArray(MushEconomy.SLOT_JOBS)
    }))()`);
    await p.click("#again");
    await p.advance(200);
    const dogsAfter = await p.ev("dogsUnlocked");
    const pass = !r.hitchBtn && dogsAfter === r.dogs && r.slotJobs;
    return { pass, detail: `free hitch button ${r.hitchBtn ? "present" : "absent"}; dogs ${r.dogs} -> ${dogsAfter} after Mush from pin; slot jobs ${r.slotJobs ? "defined" : "missing"}` };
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
    }
    const bad = Object.entries(got).filter(([, v]) => !v).map(([k]) => k);
    return { pass: bad.length === 0 && layoutOk, detail: `${Object.keys(got).length - bad.length}/${Object.keys(got).length} touch inputs worked` + (bad.length ? ` (no response: ${bad.join(", ")})` : "") + `; ${layout}` };
  } },
  ...FUN_GATES,
  ...SHIP_GATES,
  { id: 12, owner: "Brandyn" }
];
