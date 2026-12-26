// Build-time sound fetch (Docker Stage 1). Downloads the five ElevenLabs sound
// effects Brandyn approved on 2026-12-21 (made on fal, about $0.02 in all) into
// <out>/sfx/. Every file is pinned by sha256, the same way build-models.mjs and
// the Dockerfile pin the models and three.min.js.
// - A file already in <out>/sfx/ (cached) is reused only if its sha256 matches.
// - A fresh download is written only if its sha256 matches the pin.
// - A sha256 mismatch (cached or downloaded) stops the build with exit 1, so a
//   changed or swapped file never ships quietly.
// - A file that fails to download, isn't MP3 audio or is over 2 MB is skipped;
//   the game then stays quiet for that sound instead of failing.
// Usage: node fetch-sfx.mjs <outDir>
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const out = path.join(process.argv[2] || "out", "sfx");
const BASE = "https://v3b.fal.media/files/b/0ab76044/";
const FILES = {
  "bark.mp3": { file: "EZJxOf00MIKQwLTSVh6aQ_sound_effect.mp3", bytes: 24702, sha256: "ccbb39367247979a608d6bb08502895afa1c3490db15dc21cf0f03cc4d64b8e3" },
  "bells.mp3": { file: "XYOWsxmxtGmA8MulZZX-x_sound_effect.mp3", bytes: 48944, sha256: "8d9d83da7633ade437cd9aa40aa062c109eb05651839e0b14481e3af8b61f278" },
  "crash.mp3": { file: "dCd2Mg8baAl0jxVeU4a0__sound_effect.mp3", bytes: 24702, sha256: "59c27b49b80a1c02639902452949e36ebf67154c2388fc858b29fbdf3fabca68" },
  "crunch.mp3": { file: "5TiiptyqTBMDvvcR_NvcY_sound_effect.mp3", bytes: 13835, sha256: "394a6cbde354da239c828452d4713dc5e2b527556de8d7c593aba4dc55053835" },
  "chime.mp3": { file: "pg9NMW3fCHpZy9ktFoUIA_sound_effect.mp3", bytes: 33061, sha256: "0ef45c353816444a41ecaac42bb124d02b0eb9e430ec3d2856b772c4993140e3" }
};
// MP3 starts with an ID3 tag or an MPEG frame sync.
const isMp3 = (b) => (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

class HashMismatch extends Error {}
function verify(name, buf, where) {
  const want = FILES[name].sha256;
  const got = sha(buf);
  if (got !== want) throw new HashMismatch(`${name} ${where} sha256 ${got}, expected ${want}`);
}

fs.mkdirSync(out, { recursive: true });
let ok = 0;
let mismatch = false;
for (const [name, spec] of Object.entries(FILES)) {
  const dest = path.join(out, name);
  try {
    if (fs.existsSync(dest)) {
      const cached = fs.readFileSync(dest);
      verify(name, cached, "cached");
      ok++;
      console.log("sfx ok", name, cached.length, "sha256 " + spec.sha256, "(cached)");
      continue;
    }
    const res = await fetch(BASE + spec.file, { headers: { "user-agent": "mush-sfx-build" } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024) throw new Error("too large " + buf.length);
    if (!isMp3(buf)) throw new Error("not MP3");
    verify(name, buf, "download");
    fs.writeFileSync(dest, buf);
    ok++;
    console.log("sfx ok", name, buf.length, "sha256 " + spec.sha256);
  } catch (e) {
    if (e instanceof HashMismatch) {
      mismatch = true;
      console.error("sfx MISMATCH", e.message);
    } else {
      console.warn("sfx skipped", name, e.message);
    }
  }
}
console.log(`sfx: ${ok}/${Object.keys(FILES).length} verified`);
if (mismatch) {
  console.error("sfx: sha256 mismatch, stopping the build");
  process.exit(1);
}
