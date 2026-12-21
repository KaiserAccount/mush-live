# mush

## Gate checks (local only)

One command runs the gate checks against a throwaway copy of the app. It never deploys, never calls Supabase, and never runs or marks Gate 12 (Brandyn certifies it).

```bash
npm --prefix tools/gates install                     # once
npx --prefix tools/gates playwright install chromium # once, for real-browser runs and GLB checks
npm run gates                                        # add -- --shots ./gate-shots for screenshots
```

With no Chromium it falls back to jsdom (game logic and network checks; no GLB check). It exits 1 if any checked gate fails. Gates 1 to 5, 8 and 11 have no written definition yet and show as NOT CHECKED; add them in `tools/gates/gates.mjs`.
