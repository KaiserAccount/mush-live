// Build-time model pipeline for MUSH. Visual only: nothing here touches the
// orders rail, camps, pin, sit/hunger, camp miles, or biome names.
//
// Every source is CC0. Each download is checked by sha256 before use. A model
// that fails to fetch or verify is skipped; the game draws its primitive
// fallback for that entity, so a bad mirror never breaks a deploy.
//
// Kenney retired the direct /media/pages/... zip links: they now 302 to the
// HTML asset page, which failed the sha256 check and silently dropped the 10
// Kenney models from the live deploy (only husky.glb shipped). Kenney packs are
// now fetched through Kenney's current download flow (asset page ->
// /download-link/<id> -> signed /download/... URL), with the pinned Wayback
// Machine snapshot of the original zip as a fallback. The fallback matters for
// mini-characters, which Kenney republished on 2026-11-07 with different
// contents. Every candidate is still accepted only if its sha256 matches the pin.
//
// Options:
//   --strict              exit 1 unless all 11 models are present and match
//                         their pinned output sha256 (the Dockerfile uses this)
//   --sources <file>      JSON overriding pack sources (used by the unit test)
//   --retry-base-ms <n>   first retry delay, doubled each retry (default 1000)
import fs from "fs";
import path from "path";
import os from "os";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { unzipSync } from "fflate";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune, dedup, weld, resample, quantize } from "@gltf-transform/functions";

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const positional = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--sources" && argv[i - 1] !== "--retry-base-ms");
const outRoot = path.resolve(positional[0] || path.join(here, "..", "mush"));
const modelsDir = path.join(outRoot, "assets", "models");
const vendorDir = path.join(outRoot, "vendor", "three");
const STRICT = flag("--strict") || process.env.MUSH_MODELS_STRICT === "1";
const RETRIES = 3;
const RETRY_BASE_MS = Number(opt("--retry-base-ms") || 1000);
const TIMEOUT_MS = 90000;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 mush-model-build";

// A source is one of:
//   { type: "direct", url }                 plain download
//   { type: "kenney", page, id }            Kenney download flow; id is hex of "assets/<pack>"
//   { type: "file", path }                 local zip/glb (tests, offline builds)
const PACKS = {
  husky: {
    sha256: "a1e107ec4c2c62ce8cad86f750a7f6f9f2065c691dc6f88fce39667d3f4877eb",
    sources: [{ type: "direct", url: "https://static.poly.pizza/611d25c7-430f-4bb5-ab2c-d8f5f3cb9712.glb" }]
  },
  holiday: {
    sha256: "fde4d514d7297388d98058e8933ff614e071886f7ce57f9aea4b00d7698dd769",
    sources: [
      { type: "kenney", page: "https://kenney.nl/assets/holiday-kit", id: "6173736574732f686f6c696461792d6b6974" },
      { type: "direct", url: "https://kenney.nl/media/pages/assets/holiday-kit/3976a6496a-1733923970/kenney_holiday-kit.zip" },
      { type: "direct", url: "https://web.archive.org/web/20260906180829id_/https://kenney.nl/media/pages/assets/holiday-kit/3976a6496a-1733923970/kenney_holiday-kit.zip" }
    ]
  },
  nature: {
    sha256: "fa7974a0d342bfe63c38664ba9f8ec1a4aab8ea25f099bdc56870e33588c4d9d",
    sources: [
      { type: "kenney", page: "https://kenney.nl/assets/nature-kit", id: "6173736574732f6e61747572652d6b6974" },
      { type: "direct", url: "https://kenney.nl/media/pages/assets/nature-kit/37ac38a37b-1677698939/kenney_nature-kit.zip" },
      { type: "direct", url: "https://web.archive.org/web/20261023141746id_/https://kenney.nl/media/pages/assets/nature-kit/37ac38a37b-1677698939/kenney_nature-kit.zip" }
    ]
  },
  mini: {
    sha256: "9e1d48e6d7b8479ebbe84df71eb5bd8e1b3f0da546dea641890dccc8a02d0999",
    sources: [
      { type: "kenney", page: "https://kenney.nl/assets/mini-characters", id: "6173736574732f6d696e692d63686172616374657273" },
      { type: "direct", url: "https://kenney.nl/media/pages/assets/mini-characters/bfc7e272b4-1774770718/kenney_mini-characters.zip" },
      { type: "direct", url: "https://web.archive.org/web/20260929175028id_/https://kenney.nl/media/pages/assets/mini-characters/bfc7e272b4-1774770718/kenney_mini-characters.zip" }
    ]
  }
};
const sourcesFile = opt("--sources");
if (sourcesFile) {
  const over = JSON.parse(fs.readFileSync(sourcesFile, "utf8"));
  for (const [name, srcs] of Object.entries(over)) if (PACKS[name]) PACKS[name].sources = srcs;
}

// out name -> source. `keep` lists the only animation clips that ship.
// The husky's Death and Attack clips are dropped on purpose: dogs do not die.
// `sha256` pins the finished GLB, so a pre-built file is reused only if it is
// byte-identical to what this pipeline produces, and --strict can verify output.
const MODELS = [
  { out: "husky.glb", pack: "husky", keep: ["Gallop", "Gallop_Jump", "Idle", "Idle_2_HeadLow", "Eating", "Walk"], sha256: "ce18a9ec2f29c57f34fe1b075338ec8f3371a2eb34cf70971b0344feb8444cc9" },
  { out: "sled.glb", pack: "holiday", entry: "Models/GLB format/sled-long.glb", sha256: "4a7419145b19351b9206a8bf0151b17cb78bd78810a9cc380f7a612828e2b9dd" },
  { out: "musher.glb", pack: "mini", entry: "Models/GLB format/character-female-b.glb", keep: ["static", "idle", "drive", "crouch", "jump"], sha256: "12f92cce8906b5327e6c971d350455541cd1a2a1c8a19877498e21284e37a1e8" },
  { out: "tree-snow-a.glb", pack: "holiday", entry: "Models/GLB format/tree-snow-a.glb", sha256: "ee2d8ce20d5b1cbb85e6825ff81c4fb587c5a0f1251aaafb365a23f0ad56c561" },
  { out: "tree-snow-b.glb", pack: "holiday", entry: "Models/GLB format/tree-snow-b.glb", sha256: "b0725b76dfff7ed0257b7f9d6736005f148e5c0e9099fda9d08e51ff788a6ac1" },
  { out: "tree-snow-c.glb", pack: "holiday", entry: "Models/GLB format/tree-snow-c.glb", sha256: "c7ec9fd63834338200cf9ce51fc8fd20321d0544d6e3ea92af1ab5ac1dbd2632" },
  { out: "rocks-small.glb", pack: "holiday", entry: "Models/GLB format/rocks-small.glb", sha256: "a133fbbccd80158bb68c3811d796094926530e7d80500281e72109d6e1d412a1" },
  { out: "snow-pile.glb", pack: "holiday", entry: "Models/GLB format/snow-pile.glb", sha256: "f0a05e19c87963baf1175bc21eae6d6eec70e3b0ac3a8b71cfb91050516e6504" },
  { out: "lantern.glb", pack: "holiday", entry: "Models/GLB format/lantern.glb", sha256: "c93dbb7841347248864f7457fa1ab15391ac933529ef07b625d933dac92ae0c5" },
  { out: "log.glb", pack: "nature", entry: "Models/GLTF format/log_large.glb", sha256: "6864b4bad8046f940639c0af4d245136c1e698528ae6eed65ce6c7d789fbd918" },
  { out: "branch.glb", pack: "nature", entry: "Models/GLTF format/log.glb", sha256: "90e9585d31f3d7024d3ef39bb629ccd7f6b13c77c48076b39acd82cbbab3795a" }
];

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isZip = (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07);
const isGlb = (b) => b.length > 4 && b.toString("latin1", 0, 4) === "glTF";

class HttpError extends Error {
  constructor(msg, status) { super(msg); this.status = status; }
}
async function get(url, headers = {}) {
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "*/*", ...headers },
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!res.ok) throw new HttpError(url + " HTTP " + res.status, res.status);
  return { buf: Buffer.from(await res.arrayBuffer()), finalUrl: res.url, type: res.headers.get("content-type") || "" };
}

// Returns the bytes of one source, or throws with a readable reason.
async function download(src) {
  if (src.type === "file") return fs.readFileSync(path.resolve(path.dirname(path.resolve(sourcesFile || ".")), src.path));
  if (src.type === "direct") return (await get(src.url)).buf;
  if (src.type === "kenney") {
    // Kenney answers /download-link with 403 unless the request carries a
    // Referer from kenney.nl. The signed URL it returns expires, so use it at once.
    const link = await get(src.page.replace(/\/assets\/.*$/, "/download-link/") + src.id, { referer: src.page, accept: "application/json" });
    let url;
    try { url = JSON.parse(link.buf.toString("utf8")).url; } catch (e) { url = null; }
    if (!url) throw new Error(src.page + " download-link gave no url: " + link.buf.toString("utf8").slice(0, 80));
    return (await get(url, { referer: src.page })).buf;
  }
  throw new Error("unknown source type " + src.type);
}
const label = (src) => src.type === "kenney" ? "kenney download flow " + src.page : src.type === "file" ? "file " + src.path : src.url;
const transient = (err) => err.code !== "ENOENT" && (!(err instanceof HttpError) || err.status === 429 || err.status >= 500);

const cache = {};
const packSource = {};
const packFailure = {};
async function fetchPack(name) {
  if (cache[name]) return cache[name];
  // A pack that already failed stays failed for this run, so the other models
  // from the same pack do not repeat every download and retry.
  if (packFailure[name]) throw new Error(packFailure[name]);
  const pack = PACKS[name];
  const reasons = [];
  for (const src of pack.sources) {
    for (let attempt = 1; attempt <= RETRIES; attempt++) {
      try {
        const buf = await download(src);
        const h = sha(buf);
        if (h !== pack.sha256) {
          const kind = isZip(buf) || isGlb(buf) ? "archive" : "not a zip/glb (" + buf.length + " bytes, probably an HTML page)";
          reasons.push(label(src) + " sha256 " + h + " " + kind);
          break; // content mismatch will not fix itself on retry; try the next source
        }
        cache[name] = buf;
        packSource[name] = label(src);
        console.log("pack ok", name, "from", label(src), attempt > 1 ? "(attempt " + attempt + ")" : "");
        return buf;
      } catch (err) {
        const msg = label(src) + " " + (err.name === "TimeoutError" ? "timeout" : err.message);
        if (attempt < RETRIES && transient(err)) {
          const wait = RETRY_BASE_MS * 2 ** (attempt - 1);
          console.log("pack retry", name, msg, "in", wait, "ms");
          await sleep(wait);
          continue;
        }
        reasons.push(msg + (attempt > 1 ? " (after " + attempt + " attempts)" : ""));
        break;
      }
    }
  }
  packFailure[name] = "pack " + name + " unavailable: " + reasons.join(" | ");
  throw new Error(packFailure[name]);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function verifiedGlb(file, want) {
  if (!fs.existsSync(file)) return null;
  const buf = fs.readFileSync(file);
  return isGlb(buf) && sha(buf) === want ? buf : null;
}
function prebuilt(spec) {
  return verifiedGlb(path.join(modelsDir, spec.out), spec.sha256);
}

// Pinned copies of the finished Kenney GLBs (tools/prebuilt-models). They are
// used only when the output is missing, and only if their sha256 matches the
// pin, so a Docker build still ships all 11 models if a source is down,
// rate-limited, or (mini-characters) no longer publishes the pinned pack.
const prebuiltDir = path.join(here, "prebuilt-models");
function seedPrebuilt(spec) {
  if (prebuilt(spec)) return;
  const buf = verifiedGlb(path.join(prebuiltDir, spec.out), spec.sha256);
  if (!buf) return;
  fs.writeFileSync(path.join(modelsDir, spec.out), buf);
  console.log("model seeded", spec.out, "from tools/prebuilt-models (sha256 matches)");
}

async function buildModel(spec, tmp) {
  const have = prebuilt(spec);
  if (have) return { file: spec.out, bytes: have.length, sha256: spec.sha256, reused: true, clips: [] };
  const buf = await fetchPack(spec.pack);
  const work = fs.mkdtempSync(path.join(tmp, "m-"));
  let srcPath;
  if (!spec.entry) {
    srcPath = path.join(work, "src.glb");
    fs.writeFileSync(srcPath, buf);
  } else {
    const dir = path.posix.dirname(spec.entry);
    const files = unzipSync(new Uint8Array(buf), {
      filter: (f) => f.name === spec.entry || f.name.startsWith(dir + "/Textures/")
    });
    if (!files[spec.entry]) throw new Error("missing " + spec.entry);
    for (const [name, data] of Object.entries(files)) {
      if (name.endsWith("/")) continue;
      const rel = path.posix.relative(dir, name);
      const dest = path.join(work, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, data);
    }
    srcPath = path.join(work, path.posix.basename(spec.entry));
  }
  const doc = await io.read(srcPath);
  for (const anim of doc.getRoot().listAnimations()) {
    if (!spec.keep || !spec.keep.includes(anim.getName())) anim.dispose();
  }
  await doc.transform(prune(), dedup(), weld(), resample(), quantize());
  const glb = Buffer.from(await io.writeBinary(doc));
  const h = sha(glb);
  if (h !== spec.sha256) throw new Error(spec.out + " output sha256 " + h + ", expected " + spec.sha256);
  fs.writeFileSync(path.join(modelsDir, spec.out), glb);
  return { file: spec.out, bytes: glb.length, sha256: h, source: packSource[spec.pack], clips: doc.getRoot().listAnimations().map((a) => a.getName()) };
}

// three@0.160.0 ships GLTFLoader only as an ES module that imports "three".
// The game uses the global three.min.js build of the same version, so a shim
// re-exports window.THREE under the names these addons import.
function vendorThree() {
  const src = path.join(here, "node_modules", "three", "examples", "jsm");
  const files = ["loaders/GLTFLoader.js", "utils/BufferGeometryUtils.js", "utils/SkeletonUtils.js"];
  const names = new Set();
  for (const rel of files) {
    const text = fs.readFileSync(path.join(src, rel), "utf8");
    const re = /import\s*\{([^}]*)\}\s*from\s*['"]three['"]/g;
    let m;
    while ((m = re.exec(text))) m[1].split(",").map((s) => s.trim()).filter(Boolean).forEach((n) => names.add(n.split(/\s+as\s+/)[0]));
    const dest = path.join(vendorDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, text);
  }
  const list = [...names].sort();
  fs.writeFileSync(
    path.join(vendorDir, "three-shim.js"),
    "// Generated at build. Re-exports the global THREE (three.min.js r160) for ES module addons.\n" +
      "const T = window.THREE;\nexport const { " + list.join(", ") + " } = T;\nexport default T;\n"
  );
  return list.length;
}

fs.mkdirSync(modelsDir, { recursive: true });
fs.mkdirSync(vendorDir, { recursive: true });
const shimNames = vendorThree();
console.log("vendor three addons ok, shim names:", shimNames);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mush-models-"));
const built = [];
const skipped = [];
for (const spec of MODELS) {
  try {
    const r = await buildModel(spec, tmp);
    built.push(r);
    console.log(r.reused ? "model ok" : "model ok", r.file, r.bytes, r.reused ? "(pre-built, sha256 matches)" : r.clips.join(","));
  } catch (err) {
    seedPrebuilt(spec);
    const fallback = prebuilt(spec);
    if (fallback) {
      built.push({ file: spec.out, bytes: fallback.length, sha256: spec.sha256, reused: true, fallbackReason: err.message, clips: [] });
      console.log("model ok", spec.out, fallback.length, "(pre-built fallback, sha256 matches; source failed:", err.message + ")");
      continue;
    }
    skipped.push({ file: spec.out, reason: err.message });
    console.log("model SKIPPED", spec.out, err.message);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });

// Final check of what is actually on disk, independent of how it got there.
const present = MODELS.filter((s) => prebuilt(s)).map((s) => s.out);
const missing = MODELS.filter((s) => !present.includes(s.out)).map((s) => s.out);
const summary = {
  expected: MODELS.length,
  built: built.length,
  reused: built.filter((b) => b.reused).length,
  skipped: skipped.length,
  verifiedOnDisk: present.length,
  missing,
  packs: packSource,
  strict: STRICT
};
fs.writeFileSync(path.join(modelsDir, "manifest.json"), JSON.stringify({ summary, built, skipped }, null, 2) + "\n");
console.log(`models summary: ${present.length}/${MODELS.length} verified on disk, built ${built.length - summary.reused}, reused ${summary.reused}, skipped ${skipped.length}${missing.length ? ", missing: " + missing.join(",") : ""}`);
if (missing.length) {
  if (STRICT) {
    console.error("models: --strict set and not all models are present and verified; failing the build");
    process.exit(1);
  }
  console.warn("models: some models are missing; the game will draw primitives for them");
}
