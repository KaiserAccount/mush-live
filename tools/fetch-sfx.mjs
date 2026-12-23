// Build-time sound fetch (Docker Stage 1). Downloads the five ElevenLabs sound
// effects Brandyn approved on 2026-12-21 (made on fal, about $0.02 in all) into
// <out>/sfx/. A file that fails to download, isn't MP3 audio or is over 2 MB is
// skipped; the game then stays quiet for that sound instead of failing.
// Usage: node fetch-sfx.mjs <outDir>
import fs from "node:fs";
import path from "node:path";

const out = path.join(process.argv[2] || "out", "sfx");
const BASE = "https://v3b.fal.media/files/b/0ab76044/";
const FILES = {
  "bark.mp3": "EZJxOf00MIKQwLTSVh6aQ_sound_effect.mp3",
  "bells.mp3": "XYOWsxmxtGmA8MulZZX-x_sound_effect.mp3",
  "crash.mp3": "dCd2Mg8baAl0jxVeU4a0__sound_effect.mp3",
  "crunch.mp3": "5TiiptyqTBMDvvcR_NvcY_sound_effect.mp3",
  "chime.mp3": "pg9NMW3fCHpZy9ktFoUIA_sound_effect.mp3"
};
// MP3 starts with an ID3 tag or an MPEG frame sync.
const isMp3 = (b) => (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);

fs.mkdirSync(out, { recursive: true });
let ok = 0;
for (const [name, file] of Object.entries(FILES)) {
  try {
    const res = await fetch(BASE + file, { headers: { "user-agent": "mush-sfx-build" } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024) throw new Error("too large " + buf.length);
    if (!isMp3(buf)) throw new Error("not MP3");
    fs.writeFileSync(path.join(out, name), buf);
    ok++;
    console.log("sfx ok", name, buf.length);
  } catch (e) {
    console.warn("sfx skipped", name, e.message);
  }
}
console.log(`sfx: ${ok}/${Object.keys(FILES).length} fetched`);
