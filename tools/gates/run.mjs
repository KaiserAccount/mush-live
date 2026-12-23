#!/usr/bin/env node
// One command for the MUSH gate checks (local only; never touches Railway or Supabase):
//   npm --prefix tools/gates install        # once
//   npm run gates                           # real Chromium if Playwright has one, else jsdom
// Options: --engine auto|browser|jsdom  --repo <checkout>  --out report.json  --shots <dir>
// Exit code 1 when any checked gate fails. Gate 12 is Brandyn's and is never run or marked.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]] : acc), [])
);
const repo = path.resolve(args.repo || path.join(here, "..", ".."));
const want = args.engine || "auto";

let stageMod, gatesMod;
try {
  stageMod = await import("./stage.mjs");
  gatesMod = await import("./gates.mjs");
  await import("jsdom");
} catch (e) {
  console.error("Gate harness deps missing. Run: npm --prefix tools/gates install\n" + e.message);
  process.exit(2);
}
const { stage, unstage } = stageMod;
const { GATES, classifyNet } = gatesMod;

async function pickEngine() {
  if (want === "jsdom") return import("./engines/jsdom.mjs");
  const browser = await import("./engines/browser.mjs").catch(() => null);
  const ok = browser && (await browser.available());
  if (ok) return browser;
  if (want === "browser") {
    console.error("No Playwright Chromium here. Run: npx --prefix tools/gates playwright install chromium");
    process.exit(2);
  }
  return import("./engines/jsdom.mjs");
}

const st = stage(repo);
const engine = await pickEngine();
const app = await engine.start(st);
if (args.shots) fs.mkdirSync(args.shots, { recursive: true });

const results = [];
for (const g of GATES) {
  if (g.owner) { results.push({ id: g.id, status: "OWNER", detail: "certified by " + g.owner + " only; not run" }); continue; }
  if (g.todo) { results.push({ id: g.id, status: "NOT CHECKED", detail: "no definition in this repo yet; add a check in tools/gates/gates.mjs" }); continue; }
  if (g.browserOnly && !engine.canLoadModels) { results.push({ id: g.id, name: g.name, status: "SKIPPED", detail: "needs a real browser (" + engine.name + " engine)" }); continue; }
  let page;
  try {
    page = await app.open(g.open);
    const readSource = (f) => { const file = path.join(repo, "mush", f); return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null; };
    const r = await g.run(page, { models: st.models, engine: engine.name, readSource, open: (o) => app.open(o) });
    const errs = page.errors();
    const net = classifyNet(page.net());
    const status = r.skip ? "SKIPPED" : r.pass && errs.length === 0 && net.payment === 0 ? "PASS" : "FAIL";
    const extra = !r.skip && (errs.length || net.payment) ? ` | ${errs.length} errors, ${net.payment} payment-like requests` : "";
    if (args.shots && page.screenshot) await page.screenshot(path.join(args.shots, `gate-${g.id}.png`)).catch(() => {});
    results.push({ id: g.id, name: g.name, status, detail: r.detail + extra, errors: errs.slice(0, 5), requests: page.net().slice(0, 10) });
  } catch (e) {
    results.push({ id: g.id, name: g.name, status: "FAIL", detail: "check threw: " + String(e.message || e).slice(0, 200), errors: page ? page.errors().slice(0, 5) : [] });
  } finally {
    if (page) await page.close().catch(() => {});
  }
}
await app.close();
unstage(st);

const line = (r) => `${String(r.id).padStart(3)}  ${r.status.padEnd(11)} ${r.name ? r.name + " — " : ""}${r.detail}`;
console.log(`MUSH gates · engine ${engine.name} · ${repo}`);
results.forEach((r) => console.log(line(r)));
const failed = results.filter((r) => r.status === "FAIL");
const notChecked = results.filter((r) => r.status === "NOT CHECKED").map((r) => r.id);
console.log(`\n${failed.length ? failed.length + " FAILED" : "all checked gates pass"}; not checked: ${notChecked.join(", ") || "none"}; Gate 12 left to Brandyn`);
if (args.out) fs.writeFileSync(args.out, JSON.stringify({ engine: engine.name, repo, results }, null, 2));
process.exit(failed.length ? 1 : 0);
