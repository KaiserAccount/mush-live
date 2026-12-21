// MUSH gate checks. Each gate gets a fresh page (fresh localStorage, fresh run).
// A check returns { pass, detail }. Gates with no written definition in this
// repo are listed as "todo" and are reported as NOT CHECKED, never as passing.
// Gate 12 is Brandyn's to certify. This harness never runs or marks it.

const PAYMENT = /stripe|paypal|braintree|squareup|checkout|payment|billing|\/charge/i;

export function classifyNet(net) {
  return { total: net.length, payment: net.filter((r) => PAYMENT.test(r.url) || r.method !== "GET").length };
}

const failNow = (p, why = "Gate check.") => p.ev(`(alive && fail(${JSON.stringify(why)}), alive)`);
const visible = (p, sel) => p.ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return !!el && el.style.display !== "none"; })()`);

export const GATES = [
  { id: "H", name: "Health: boots, frames run, no errors, no network", always: true, async run(p) {
    const start = await p.ev("mile");
    await p.advance(20000);
    const end = await p.ev("mile");
    const errs = p.errors();
    const net = classifyNet(p.net());
    const pass = end > start && errs.length === 0 && net.total === 0;
    return { pass, detail: `mile ${(+start).toFixed(1)} -> ${(+end).toFixed(1)} in 20 s, ${errs.length} page/console errors, ${net.total} off-site or non-GET requests (${net.payment} payment-like)` + (errs.length ? `; first error: ${errs[0].slice(0, 160)}` : "") };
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
  { id: 1, todo: true },
  { id: 2, todo: true },
  { id: 3, todo: true },
  { id: 4, todo: true },
  { id: 5, todo: true },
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
  { id: 8, todo: true },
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
  { id: 11, todo: true },
  { id: 12, owner: "Brandyn" }
];
