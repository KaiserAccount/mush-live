// No-browser engine. Runs the real index.html game script in jsdom with a stub
// WebGL renderer and a fixed 60 fps clock. Good for game logic and network
// checks; it cannot load the ES-module model layer, so GLB loading is browser only.
import fs from "node:fs";
import path from "node:path";
import { JSDOM, VirtualConsole } from "jsdom";

export const name = "jsdom";
export const canLoadModels = false;

// A page's unhandled promise rejection is a console error in Chromium; count it
// against the page that is open instead of crashing the run.
let current = null;
process.on("unhandledRejection", (e) => { if (current) current.push("unhandled rejection " + String((e && e.message) || e)); });

export async function start(st) {
  const read = (f) => fs.readFileSync(path.join(st.mush, f), "utf8");
  const html = read("index.html").replace(/<script src="([^"]+)"><\/script>/g, (all, src) => {
    if (src === "config.js") return "<script>window.MUSH_SUPABASE=null;</script>";
    const file = path.join(st.mush, src);
    if (!fs.existsSync(file)) return all;
    const body = fs.readFileSync(file, "utf8").replace(/<\/script/gi, "<\\/script");
    return src === "three.min.js"
      ? "<script>" + body + "</script><script>__GATES_STUB_RENDERER__()</script>"
      : "<script>" + body + "</script>";
  });
  // Wave 10: ES modules (<script type="module" src="...">). jsdom does not run
  // module scripts, so inline each local module as a classic script with its
  // export keywords removed (the module also publishes its API on window).
  // Browsers run module scripts deferred, after the classic scripts but before
  // DOMContentLoaded and the first frame; the game reads module APIs lazily
  // per frame, so running them here at their tag position is equivalent.
  // A module that imports cannot be inlined and fails loudly instead of
  // being silently skipped.
  const modded = html.replace(/<script type="module" src="([^"]+)"><\/script>/g, (all, src) => {
    const file = path.join(st.mush, src);
    if (!fs.existsSync(file)) return "<script>throw new Error('missing module " + src + "')</script>";
    let body = fs.readFileSync(file, "utf8");
    if (/^\s*import\s/m.test(body) || /^\s*export\s*(\*|\{)[^;]*from/m.test(body) || /\bimport\s*\(/.test(body)) {
      return "<script>throw new Error('jsdom gate cannot inline module with imports: " + src + "')</script>";
    }
    body = body.replace(/^(\s*)export\s+(default\s+)?/gm, "$1").replace(/<\/script/gi, "<\\/script");
    return "<script>" + body + "\n</script>";
  });
  return { open: (opts) => open(modded, opts || {}), close: async () => {} };
}

async function open(html, opts) {
  const errors = [];
  current = errors;
  const warnings = [];
  const net = [];
  let clock = 0;
  let rafQ = [];
  let frames = 0;
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(String((e && (e.stack || e.message)) || e)));
  vc.on("error", (...a) => errors.push("console.error " + a.join(" ")));
  vc.on("warn", (...a) => warnings.push(a.join(" ")));
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    url: "http://localhost/",
    virtualConsole: vc,
    beforeParse(w) {
      w.performance.now = () => clock;
      w.__realNow = () => Number(process.hrtime.bigint()) / 1e6;
      if (opts.mobile) { Object.defineProperty(w, "innerWidth", { value: 390 }); Object.defineProperty(w, "innerHeight", { value: 844 }); }
      w.requestAnimationFrame = (cb) => { rafQ.push(cb); return rafQ.length; };
      w.cancelAnimationFrame = () => {};
      const record = (kind) => (url, opts) => {
        net.push({ kind, url: String(url), method: ((opts && opts.method) || "GET").toUpperCase() });
        return new w.Promise((_, reject) => reject(new w.TypeError("Failed to fetch (blocked by gate harness)")));
      };
      w.fetch = record("fetch");
      w.navigator.sendBeacon = (url) => { net.push({ kind: "beacon", url: String(url), method: "POST" }); return false; };
      w.WebSocket = class { constructor(url) { net.push({ kind: "websocket", url: String(url), method: "GET" }); throw new Error("blocked"); } };
      const xo = w.XMLHttpRequest.prototype.open;
      w.XMLHttpRequest.prototype.open = function (method, url) { net.push({ kind: "xhr", url: String(url), method: String(method).toUpperCase() }); return xo.apply(this, arguments); };
      w.XMLHttpRequest.prototype.send = function () {};
      const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ width: 0 })), set: (t, k, v) => { t[k] = v; return true; } });
      w.HTMLCanvasElement.prototype.getContext = function () { return ctx2d; };
      if (opts.noStorage) {
        // A sandboxed frame or strict privacy mode: any storage access throws.
        Object.defineProperty(w, "localStorage", { get() { throw new w.DOMException("The operation is insecure.", "SecurityError"); } });
      }
      w.__GATES_STUB_RENDERER__ = () => {
        if (opts.noWebGL) {
          // A browser with WebGL off: three.js throws when the renderer is made.
          w.THREE.WebGLRenderer = class { constructor() { throw new Error("Error creating WebGL context."); } };
          return;
        }
        w.THREE.WebGLRenderer = class {
          constructor() { this.domElement = w.document.createElement("canvas"); this.shadowMap = {}; }
          setPixelRatio() {} setSize() {} setClearColor() {} render() { frames++; }
        };
      };
    }
  });
  const w = dom.window;
  const advance = async (ms) => {
    const steps = Math.max(1, Math.round(ms / (1000 / 60)));
    for (let i = 0; i < steps; i++) {
      if (i % 60 === 0) await new Promise((r) => setImmediate(r));
      clock += 1000 / 60;
      const q = rafQ;
      rafQ = [];
      q.forEach((cb) => { try { cb(clock); } catch (e) { errors.push(String(e.stack || e)); } });
    }
  };
  await advance(100);
  // The game opens on its title screen; every gate except the title checks
  // starts from a running sled, as a player who pressed Mush would.
  if (!opts.noAutoStart) {
    const start = w.document.getElementById("start");
    const title = w.document.getElementById("title");
    if (start && title && title.classList.contains("show")) { start.click(); await advance(100); }
  }
  return {
    ev: async (expr) => { try { return JSON.parse(JSON.stringify(w.eval(expr)) ?? "null"); } catch (e) { errors.push("eval " + expr + ": " + e.message); throw e; } },
    click: async (sel) => { const el = w.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.click(); },
    key: async (k) => {
      w.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
      w.dispatchEvent(new w.KeyboardEvent("keyup", { key: k, bubbles: true }));
    },
    advance,
    frames: () => frames,
    net: () => net.slice(),
    errors: () => errors.slice(),
    warnings: () => warnings.slice(),
    glb: () => [],
    screenshot: async () => null,
    close: async () => w.close()
  };
}
