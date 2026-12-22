// Real-browser engine. Starts the staged server.js on a free port with no
// Supabase settings, opens it in headless Chromium (Playwright) with a fake
// clock, and records every request, page error, console error and GLB response.
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";

export const name = "browser";
export const canLoadModels = true;

async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on("error", reject);
  });
}

export async function available() {
  try {
    const { chromium } = await import("playwright");
    const b = await chromium.launch();
    await b.close();
    return true;
  } catch (e) {
    return false;
  }
}

export async function start(st) {
  const { chromium } = await import("playwright");
  const port = await freePort();
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^SUPABASE_|^MUSH_|^ELEVENLABS/i.test(k)));
  env.PORT = String(port);
  const server = spawn(process.execPath, [path.join(st.root, "server.js")], { env, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (d) => { if (/listening/.test(String(d))) resolve(); });
    server.on("exit", (c) => reject(new Error("server.js exited " + c)));
  });
  const origin = "http://127.0.0.1:" + port;
  const browser = await chromium.launch();
  return {
    origin,
    open: (opts) => open(browser, origin, opts || {}),
    close: async () => { await browser.close(); server.kill(); }
  };
}

async function open(browser, origin, opts) {
  const ctx = await browser.newContext(opts.mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  const warnings = [];
  const reqs = [];
  const glb = [];
  page.on("pageerror", (e) => errors.push("pageerror " + (e.stack || e.message)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("console.error " + m.text());
    if (m.type() === "warning") warnings.push(m.text());
  });
  page.on("request", (r) => reqs.push({ kind: r.resourceType(), url: r.url(), method: r.method() }));
  page.on("response", (r) => { if (/\.glb(\?|$)/.test(r.url())) glb.push({ url: r.url(), status: r.status() }); });
  // Real clock for frame timing (gate 8), kept before the fake clock goes in.
  await page.addInitScript(() => { const p = performance; const n = p.now.bind(p); window.__realNow = () => n(); });
  await page.clock.install({ time: new Date("2026-12-21T12:00:00Z") });
  await page.goto(origin + "/", { waitUntil: "load" });
  await page.clock.runFor(100);
  // let module scripts and GLB fetches settle (network is real time)
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.clock.runFor(500);
  if (!opts.noAutoStart) {
    await page.evaluate(() => { const s = document.getElementById("start"), t = document.getElementById("title"); if (s && t && t.classList.contains("show")) s.click(); });
    await page.clock.runFor(100);
  }
  return {
    ev: (expr) => page.evaluate(expr),
    click: (sel) => page.$eval(sel, (el) => el.click()),
    key: (k) => page.keyboard.press(k === " " ? "Space" : k),
    advance: (ms) => page.clock.runFor(Math.round(ms)),
    frames: () => null,
    net: () => reqs.filter((r) => !r.url.startsWith(origin + "/") || r.method !== "GET"),
    errors: () => errors.slice(),
    warnings: () => warnings.slice(),
    glb: () => glb.slice(),
    screenshot: (file) => page.screenshot({ path: file }),
    close: () => ctx.close()
  };
}
