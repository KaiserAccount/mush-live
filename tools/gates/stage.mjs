// Builds a throwaway copy of the app (server.js + mush/) in a temp folder, the
// same shape Docker Stage 2 produces, without touching the working tree:
// - mush/three.min.js from npm three@0.160.0, checked against the Dockerfile pin
// - mush/vendor/three/ addons + three-shim.js, the same way build-models.mjs makes them
// - mush/assets/models/*.glb only if they were already built (node tools/build-models.mjs ./mush)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
export const THREE_SHA256 = "170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa";

function threeDir() {
  // three's exports map hides package.json, so walk up from its main entry.
  let d = path.dirname(require.resolve("three"));
  while (!fs.existsSync(path.join(d, "package.json"))) d = path.dirname(d);
  return d;
}

export function threeMin() {
  const buf = fs.readFileSync(path.join(threeDir(), "build", "three.min.js"));
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  if (sha !== THREE_SHA256) throw new Error("three.min.js sha256 " + sha + " does not match the Dockerfile pin");
  return buf;
}

function vendorThree(vendorDir) {
  const src = path.join(threeDir(), "examples", "jsm");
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
  fs.writeFileSync(
    path.join(vendorDir, "three-shim.js"),
    "const T = window.THREE;\nexport const { " + [...names].sort().join(", ") + " } = T;\nexport default T;\n"
  );
}

export function stage(repoRoot) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "mush-gates-"));
  fs.copyFileSync(path.join(repoRoot, "server.js"), path.join(out, "server.js"));
  fs.cpSync(path.join(repoRoot, "mush"), path.join(out, "mush"), { recursive: true });
  const mush = path.join(out, "mush");
  if (!fs.existsSync(path.join(mush, "three.min.js"))) fs.writeFileSync(path.join(mush, "three.min.js"), threeMin());
  if (!fs.existsSync(path.join(mush, "vendor", "three", "three-shim.js"))) vendorThree(path.join(mush, "vendor", "three"));
  // Sound files are fetched at Docker build (tools/fetch-sfx.mjs), not committed.
  // If the checkout has none, fetch them here (sha256-pinned) so a real browser
  // does not log 404s for sfx/*.mp3. Set MUSH_GATES_NO_SFX=1 to skip.
  const sfxDir = path.join(mush, "sfx");
  const haveSfx = fs.existsSync(sfxDir) && fs.readdirSync(sfxDir).some((f) => f.endsWith(".mp3"));
  const fetchSfx = path.join(repoRoot, "tools", "fetch-sfx.mjs");
  if (!haveSfx && fs.existsSync(fetchSfx) && process.env.MUSH_GATES_NO_SFX !== "1") {
    spawnSync(process.execPath, [fetchSfx, mush], { stdio: "ignore", timeout: 60000 });
  }
  const modelsDir = path.join(mush, "assets", "models");
  const models = fs.existsSync(modelsDir) ? fs.readdirSync(modelsDir).filter((f) => f.endsWith(".glb")) : [];
  return { root: out, mush, models };
}

export function unstage(st) {
  if (st && st.root && st.root.startsWith(os.tmpdir())) fs.rmSync(st.root, { recursive: true, force: true });
}
