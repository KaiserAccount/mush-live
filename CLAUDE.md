# CLAUDE.md — Husky Rush / MUSH (Husky Rush · Game Dev) — Atomic Claude Duet Instructions

> **Active Repository (GitHub):** `KaiserAccount/mush-live` (`https://github.com/KaiserAccount/mush-live`, public deploy repo; private archive/source: `KaiserAccount/mush`)
> **Default & Deploy Branch:** `main` (Railway deploys `Mush/mush-web`)
> **Owner Bot:** Husky Rush · Game Dev (`692fd02f-8558-40a0-b40f-7bf3626d22a8`)
> **Live URL:** `https://mush-web-production.up.railway.app`
> **Active Linear Issue:** `BRA-193` (*Prove all 12 gates green on the live URL*) — local fix branch `fix/red-gates-6-10-7-9`

---

## Ready-to-Paste Kickoff Prompt (Claude Duet)

```text
Work on the GitHub repository KaiserAccount/mush-live (https://github.com/KaiserAccount/mush-live).
Read CLAUDE.md at the repository root first, then inspect package.json, Dockerfile, server.js, mush/, test/orders.test.js, and branch fix/red-gates-6-10-7-9.
Execute Atomic Unit 1 end-to-end on a new short-lived branch created from main (agent/<issue>-<short-desc>) following the Atomic Execution Protocol in CLAUDE.md:
1. Run npm test (node test/orders.test.js), verify tools/build-models.mjs / Docker build parity, and start server.js locally.
2. Run headless browser QA verifying zero page errors, zero unintended payment requests, 3D GLB model loading, and the 12-gate checklist (leaving Gate 12 strictly untouched — Brandyn certifies Gate 12).
3. Open a reviewable PR targeting main (DO NOT deploy to live Railway, DO NOT touch production Supabase, DO NOT certify Gate 12) and output ONE concise RUN-REPORT (changes, test results, gate verification screenshots/metrics, PR URL, and items gated on Brandyn's explicit approval).
Do not ask follow-up questions. Do not schedule background check-ins. Stop after the RUN-REPORT.
```

---

## 1. App Overview & Product Goal

**Husky Rush (MUSH)** is a 3D browser dog-sled / frontier village web game built with Three.js and Node.js:

- **Core Loop & Goals:** Real downloadable CC0 3D assets placed in-game (Quaternius husky via Poly Pizza, Kenney Holiday/Nature/Mini Characters kits), stable 30-mile rail/village map features, order/progression mechanics, and planned ElevenLabs MP3/WAV sound design (gated on Brandyn's ElevenLabs key decision — Linear `BRA-194`).
- **Target Player:** Casual browser/mobile gamers; owner/reviewer is Brandyn McKeen.
- **Current Status:**
  - Live on Railway at `https://mush-web-production.up.railway.app` (`Mush/mush-web`).
  - Red-gate fixes for **Gates 6, 7, 9, and 10** (Linear `BRA-193`) are verified locally on branch `fix/red-gates-6-10-7-9` (base `main` `953a268`) with zero page errors and zero payment requests; no PR merged or deployed yet.
  - **Gate 12** is Brandyn-certified only (never touch or auto-certify).
  - **BRA-194** (ElevenLabs audio) is paused/skipped until Brandyn approves the key.

---

## 2. Architecture & Verified Repo Map

- **Stack:** Node.js (`node:20-alpine` in Docker), vanilla JS + Three.js `0.160.0` (`mush/three.min.js` + `GLTFLoader` fetched/verified by sha256 at Docker build time), custom Node static/API server (`server.js`), Supabase SQL schema (`supabase/mush.sql`).
- **Verified File Map (`KaiserAccount/mush-live@main` — 17 files):**
  - `package.json` — scripts: `start` (`node server.js`), `test` (`node test/orders.test.js`)
  - `server.js` — Node HTTP server serving `mush/` and order/game endpoints
  - `Dockerfile` — two-stage `node:20-alpine` build:
    - Stage 1 (`models`): runs `tools/build-models.mjs` to fetch CC0 GLBs, verify sha256 hashes, trim clips (no Death/Attack), quantize, and emit `mush/assets/models/*.glb` + `GLTFLoader` (skips failed mirrors gracefully so primitives stay intact)
    - Stage 2 (`app`): copies `server.js`, `mush/`, built models, and verifies/fetches `three@0.160.0` `three.min.js` by sha256
  - `mush/index.html` — main 3D game entrypoint
  - `mush/config.js` — game configuration constants
  - `mush/models.js` — 3D GLB model loader & primitive fallbacks
  - `mush/orders.js` — order/economy logic
  - `test/orders.test.js` — automated orders unit test suite
  - `supabase/mush.sql` — `mush` schema SQL definition
  - `tools/build-models.mjs`, `tools/package.json` — CC0 GLB model pipeline
  - `.dockerignore`, `README.md`
- **Branches:**
  - `main` — production deploy branch (`953a268`)
  - `fix/red-gates-6-10-7-9` — local/pushed red-gate fixes for `BRA-193` (`1a95709`)

---

## 3. Environment & Services (Names Only — Never Commit Values)

- **Railway Deployment:**
  - Project / Service: `Mush` / `mush-web`
  - Live URL: `https://mush-web-production.up.railway.app`
- **Required Env Var Names (never commit values):**
  - `PORT` — injected automatically by Railway for `server.js`
  - Supabase env var names (if/when cloud persistence is enabled — NEVER commit `service_role` keys)
  - ElevenLabs key env var (gated on `BRA-194` / Brandyn's approval)
- **Database:**
  - Supabase schema: `mush` (defined in `supabase/mush.sql`). NEVER run production migrations without Brandyn's explicit yes, and NEVER touch unrelated schemas (e.g., `overwash`).

---

## 4. Build, Run & Deploy Commands (Verified)

```bash
# Run unit tests (orders suite)
npm test

# Run local server
PORT=3000 npm start

# Build CC0 3D models locally (mirrors Docker Stage 1)
npm --prefix tools install --no-audit --no-fund
node tools/build-models.mjs ./mush

# Full Docker build & local run (exact Railway parity)
docker build -t mush-live-local .
docker run --rm -p 3000:3000 -e PORT=3000 mush-live-local
```

---

## 5. Complete Testing & Verification Protocol

Every atomic unit MUST pass ALL checks locally before opening/updating a PR:

1. **Unit Tests:**
   - `npm test` (`node test/orders.test.js`) exits `0` with all assertions passing.
2. **Docker / Model Pipeline Parity:**
   - `tools/build-models.mjs` completes cleanly (all sha256-verified CC0 GLBs present under `mush/assets/models/*.glb`, no unhandled crashes).
   - `docker build` succeeds cleanly when Docker is available.
3. **Headless Browser & 12-Gate Verification (Local Preview Only):**
   - Serve locally (`PORT=3000 npm start`) and run headless Chromium/Playwright checks.
   - Assert **zero** uncaught `pageerror` events, zero console `error` logs, and **zero** unintended live payment requests.
   - Verify affected gates (especially Gates 6, 7, 9, 10 for `BRA-193`: e.g., Gate 6 Rail / village stability across 30-mile run) with visual screenshots attached to the RUN-REPORT.
   - **NEVER touch or certify Gate 12** (Brandyn certifies Gate 12 personally).
4. **Secret Scan (Mandatory Before Every Commit/Push):**
   ```bash
   rg -i "service_role|sk_|eyJ|token|secret|bearer|AKIA|shpat_" --glob '!package-lock.json' .
   ```

---

## 6. Atomic Execution Protocol for Claude Duet

Operate under Brandyn's **Complete-Pack, Zero-Chatter** Claude Duet rules:

- **Role Split:** Claude Duet = PM, spec/gate verifier, and browser QA; Claude Code = builder executing atomic code units.
- **One Complete Pack, No Drip-Feeding:** Never ask follow-up questions mid-run unless blocked on an irreversible approval gate.
- **Atomic Unit Structure:** Every unit defines:
  1. **Source:** exact branch & files to inspect.
  2. **Scope:** single cohesive change (one issue = one branch = one PR).
  3. **Acceptance Criteria:** `npm test` green, local server + GLB models verified, headless browser gate checks green with zero page errors and zero payment requests.
  4. **Stopping Point:** commit to short-lived branch (`agent/<issue>-<short-desc>`), run full verification, open PR targeting `main`, emit ONE `RUN-REPORT`, and stop.
- **Deploy Gate:** NEVER merge to `main` or deploy to Railway without Brandyn's explicit approval.
- **No Idle Check-Ins:** No recurring pings; one `RUN-REPORT` per run.

---

## 7. Active Backlog & Next Priorities

- **Unit 1 (`BRA-193` Red-Gate PR & Local Re-Verification):** Review `fix/red-gates-6-10-7-9` against `main`, re-run `npm test` + headless browser checks for Gates 6, 7, 9, and 10 locally, and prepare a clean PR targeting `main` (holding merge/deploy and Gate 12 for Brandyn).
- **Unit 2 (Automated Browser Gate Harness):** Add a repeatable local Playwright gate-verification script so all non-Brandyn gates (1–11) run with a single command before any PR.
- **Unit 3 (`BRA-194` ElevenLabs Sound Design — GATED):** Wait for Brandyn's explicit approval and key decision before adding ElevenLabs MP3/WAV audio generation.

---

## 8. Hard Guardrails

- **NEVER** commit directly to `main`.
- **NEVER** force-push, amend shared commits, or rewrite git history.
- **NEVER** commit secrets, API tokens, Supabase `service_role` keys, or `.env` files.
- **NEVER** touch Gate 12, deploy to live Railway, trigger live payments, or apply migrations to production Supabase without Brandyn's explicit approval.
