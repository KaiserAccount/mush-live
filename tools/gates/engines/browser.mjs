// Real-browser engine. Starts the staged server.js on a free port with no
// Supabase settings, opens it in headless Chromium (Playwright) with a fake
// clock, and records every request, page error, console error and GLB response.
import { spawn } from "node:child_process";
import fs from "node:fs";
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

// Which Chromium to launch, in order:
// 1. process.env.CHROME_PATH, when set
// 2. Playwright's own Chromium, when it is installed
// 3. the system Google Chrome at /usr/bin/google-chrome
// Headless Chrome on Linux gets SwiftShader flags so WebGL works without a GPU.
const SYSTEM_CHROME = "/usr/bin/google-chrome";
const SWIFTSHADER = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

async function launchOptions(chromium) {
  const linuxHeadless = process.platform === "linux";
  const withFlags = (o) => (linuxHeadless ? { ...o, args: SWIFTSHADER } : o);
  if (process.env.CHROME_PATH) return withFlags({ executablePath: process.env.CHROME_PATH });
  let bundled = null;
  try { bundled = chromium.executablePath(); } catch (e) { bundled = null; }
  if (bundled && fs.existsSync(bundled)) return {};
  if (fs.existsSync(SYSTEM_CHROME)) return withFlags({ executablePath: SYSTEM_CHROME });
  return null;
}

export async function available() {
  try {
    const { chromium } = await import("playwright");
    const opts = await launchOptions(chromium);
    if (!opts) return false;
    const b = await chromium.launch(opts);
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
  const opts = await launchOptions(chromium);
  if (!opts) throw new Error("No Chromium found: set CHROME_PATH, install Playwright Chromium, or install Google Chrome at " + SYSTEM_CHROME);
  const browser = await chromium.launch(opts);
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
  // F18 hard devices, the same way the jsdom engine fakes them:
  // noWebGL: the canvas never hands out a WebGL context, so three.js throws
  // when the renderer is made; noStorage: any localStorage access throws.
  if (opts.noWebGL) {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (/webgl/i.test(String(type))) return null;
        return get.call(this, type, ...rest);
      };
    });
  }
  if (opts.noStorage) {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("The operation is insecure.", "SecurityError"); } });
    });
  }
  await page.clock.install({ time: new Date("2026-12-21T12:00:00Z") });
  // install() alone lets the fake clock keep ticking with real time, so on a slow
  // headless run the game advanced between steps (Gate 5 saw the restart drift
  // past the pin; Gate 3 saw old toasts expire mid-check). Pause once loaded so
  // only advance() (clock.runFor) moves game time, as the jsdom engine does.
  await page.goto(origin + "/", { waitUntil: "load" });
  await page.clock.runFor(100);
  // let module scripts and GLB fetches settle (network is real time)
  await page.waitForLoadState("networkidle").catch(() => {});
  // pauseAt only accepts a time at or after the clock's current time, and the
  // clock keeps moving while the call is in flight, so aim a little ahead.
  for (let ahead = 250; ; ahead *= 2) {
    try { await page.clock.pauseAt((await page.evaluate(() => Date.now())) + ahead); break; }
    catch (e) { if (ahead >= 4000 || !/past/.test(String(e.message))) throw e; }
  }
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
    // blob: and data: URLs are made inside the page (e.g. GLB textures), never network calls.
    net: () => reqs.filter((r) => !/^(blob|data):/.test(r.url) && (!r.url.startsWith(origin + "/") || r.method !== "GET")),
    errors: () => errors.slice(),
    warnings: () => warnings.slice(),
    glb: () => glb.slice(),
    screenshot: (file) => page.screenshot({ path: file }),
    close: () => ctx.close()
  };
}
