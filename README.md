# mush

## Gate checks (local only)

One command runs the gate checks against a throwaway copy of the app. It never deploys, never calls Supabase, and never runs or marks Gate 12 (Brandyn certifies it).

```bash
npm --prefix tools/gates install                     # once
npx --prefix tools/gates playwright install chromium # once, for real-browser runs and GLB checks
npm run gates                                        # add -- --shots ./gate-shots for screenshots
```

With no Chromium it falls back to jsdom (game logic and network checks; no GLB check or phone layout check). It exits 1 if any checked gate fails. The gate definitions and where each came from are at the top of `tools/gates/gates.mjs`.

## Game loop (design doc 2026-12-21)

Score with a clean-clear streak, three trail tasks at a time that rank you up
(Greenhorn to Legend of the Line, each rank adds to the score multiplier), a
6-biscuit bag refilled by camps and biscuit tins, sled bells, paced obstacle
waves with rest blocks, a story beat at each camp ("The Long Night") kept in a
trail journal, and a kennel with each dog's personality. Logic lives in
`mush/progress.js` (no clock, no prices, no network); numbers in
`mush/economy.js`. Checked by fun gates F1-F10 in `npm run gates`, and by
`node test/progress.test.js`. Bot play-test: `node tools/gates/playtest.mjs . 0.1 10`.
