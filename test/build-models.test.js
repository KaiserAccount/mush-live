// node test/build-models.test.js — offline checks for tools/build-models.mjs.
// Uses a local HTTP server and the committed, sha256-pinned GLBs in
// tools/prebuilt-models, so it never touches kenney.nl or the network.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const { spawn } = require("child_process");

const repo = path.join(__dirname, "..");
const tools = path.join(repo, "tools");
const prebuilt = path.join(tools, "prebuilt-models");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const KENNEY = ["sled.glb", "musher.glb", "tree-snow-a.glb", "tree-snow-b.glb", "tree-snow-c.glb", "rocks-small.glb", "snow-pile.glb", "lantern.glb", "log.glb", "branch.glb"];

let passed = 0;
function ok(name) { passed++; console.log("ok", name); }

// 1. The committed fallback GLBs match the pins in build-models.mjs.
{
  const src = fs.readFileSync(path.join(tools, "build-models.mjs"), "utf8");
  for (const f of KENNEY) {
    const m = src.match(new RegExp('out: "' + f.replace(".", "\\.") + '"[^\\n]*sha256: "([0-9a-f]{64})"'));
    assert.ok(m, "pin for " + f);
    assert.strictEqual(sha(fs.readFileSync(path.join(prebuilt, f))), m[1], f + " prebuilt sha256 matches pin");
  }
  assert.ok(!fs.existsSync(path.join(prebuilt, "husky.glb")), "husky is fetched, not vendored");
  ok("prebuilt Kenney GLBs match their pinned sha256");
}

function workdir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mush-bm-test-"));
  fs.cpSync(tools, path.join(d, "tools"), { recursive: true, filter: (s) => !s.includes("node_modules") && !s.includes(path.sep + "gates") });
  fs.symlinkSync(path.join(tools, "node_modules"), path.join(d, "tools", "node_modules"));
  return d;
}
// Async on purpose: spawnSync would block this process's event loop, and the
// mock HTTP server below could never answer the build's downloads.
function run(d, args) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, [path.join(d, "tools", "build-models.mjs"), ...args], { timeout: 120000 });
    let out = "";
    c.stdout.on("data", (b) => { out += b; });
    c.stderr.on("data", (b) => { out += b; });
    c.on("close", (code) => resolve({ code, out }));
  });
}
function manifest(out) { return JSON.parse(fs.readFileSync(path.join(out, "assets", "models", "manifest.json"), "utf8")); }

(async () => {
  // Mock Kenney: old direct links 302 to an HTML page (the live bug), the
  // download flow needs a Referer, and the signed URL serves bytes we choose.
  const html = Buffer.from("<!DOCTYPE html><html><body>asset page</body></html>");
  let hits = { link403: 0, flaky: 0 };
  const server = http.createServer((req, res) => {
    const u = req.url;
    if (u.startsWith("/media/")) { res.writeHead(302, { location: "/assets/page" }); return res.end(); }
    if (u === "/assets/page") { res.writeHead(200, { "content-type": "text/html" }); return res.end(html); }
    if (u.startsWith("/download-link/")) {
      if (!req.headers.referer) { hits.link403++; res.writeHead(403); return res.end('{"error":"forbidden"}'); }
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ url: "http://127.0.0.1:" + server.address().port + "/download/signed" }));
    }
    if (u === "/download/signed") { res.writeHead(200); return res.end(html); } // wrong bytes: sha mismatch
    if (u === "/flaky") { hits.flaky++; if (hits.flaky < 3) { res.writeHead(503); return res.end("busy"); } res.writeHead(200); return res.end(html); }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const kenneySources = (slug, id) => ([
    { type: "kenney", page: base + "/assets/" + slug, id },
    { type: "direct", url: base + "/media/" + slug + ".zip" },
    { type: "direct", url: base + "/flaky" }
  ]);

  // 2. Sources broken like live Kenney: fallback GLBs fill all 10 Kenney models.
  {
    const d = workdir();
    const srcFile = path.join(d, "sources.json");
    fs.writeFileSync(srcFile, JSON.stringify({
      husky: [{ type: "file", path: "missing-husky.glb" }],
      holiday: kenneySources("holiday-kit", "aa"),
      nature: kenneySources("nature-kit", "bb"),
      mini: kenneySources("mini-characters", "cc")
    }));
    const out = path.join(d, "out");
    const r = await run(d, [out, "--sources", srcFile, "--strict", "--retry-base-ms", "10"]);
    const m = manifest(out);
    assert.strictEqual(m.summary.verifiedOnDisk, 10, r.out);
    assert.deepStrictEqual(m.summary.missing, ["husky.glb"]);
    assert.strictEqual(r.code, 1, "strict fails when a model is missing\n" + r.out);
    assert.ok(hits.link403 === 0, "download-link requests carried a Referer");
    assert.ok(hits.flaky >= 3, "transient 503 was retried");
    for (const f of KENNEY) assert.ok(fs.existsSync(path.join(out, "assets", "models", f)), f);
    assert.ok(/models summary: 10\/11/.test(r.out), r.out);
    const r2 = await run(d, [out, "--sources", srcFile, "--retry-base-ms", "10"]);
    assert.strictEqual(r2.code, 0, "without --strict a missing model does not fail the build");
    ok("broken Kenney links fall back to pinned GLBs; --strict fails only when a model is missing");
    fs.rmSync(d, { recursive: true, force: true });
  }

  // 3. A tampered fallback file is never used.
  {
    const d = workdir();
    const bad = path.join(d, "tools", "prebuilt-models", "musher.glb");
    const b = fs.readFileSync(bad); b[b.length - 1] ^= 0xff; fs.writeFileSync(bad, b);
    const srcFile = path.join(d, "sources.json");
    fs.writeFileSync(srcFile, JSON.stringify({ mini: [{ type: "direct", url: base + "/assets/page" }] }));
    const out = path.join(d, "out");
    const r = await run(d, [out, "--sources", srcFile, "--retry-base-ms", "10"]);
    assert.ok(!fs.existsSync(path.join(out, "assets", "models", "musher.glb")), "tampered musher not copied\n" + r.out);
    ok("tampered prebuilt GLB is rejected by sha256");
    fs.rmSync(d, { recursive: true, force: true });
  }

  // 4. Already-built outputs whose sha256 matches are reused without downloading.
  {
    const d = workdir();
    const out = path.join(d, "out");
    fs.mkdirSync(path.join(out, "assets", "models"), { recursive: true });
    for (const f of fs.readdirSync(path.join(repo, "mush", "assets", "models")).filter((f) => f.endsWith(".glb"))) {
      fs.copyFileSync(path.join(repo, "mush", "assets", "models", f), path.join(out, "assets", "models", f));
    }
    const srcFile = path.join(d, "sources.json");
    const dead = [{ type: "direct", url: "http://127.0.0.1:9/unreachable" }];
    fs.writeFileSync(srcFile, JSON.stringify({ husky: dead, holiday: dead, nature: dead, mini: dead }));
    const r = await run(d, [out, "--sources", srcFile, "--strict", "--retry-base-ms", "10"]);
    assert.strictEqual(r.code, 0, r.out);
    const m = manifest(out);
    assert.strictEqual(m.summary.verifiedOnDisk, 11);
    assert.strictEqual(m.summary.reused, 11);
    assert.ok(!/pack retry|pack ok/.test(r.out), "no downloads when outputs are already valid");
    ok("valid existing GLBs are reused and --strict passes 11/11");
    fs.rmSync(d, { recursive: true, force: true });
  }

  server.close();
  console.log("build-models tests ok (" + passed + "/4)");
})().catch((e) => { console.error(e); process.exit(1); });
