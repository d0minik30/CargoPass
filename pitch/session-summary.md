# Session summary (5 Dec 2026, evening)

PoliHack v20, team HouseOfHalTech, product e-Transport Copilot (app name not chosen: `[app name]`).
Krisztian owns the ANAF simulator and the pitch. This file is local (`pitch/` is in `.gitignore`).

Rule: commit/push only after Krisztian approves; no AI co-author trailer; pull → checks → push.

## pitch/ folder (local only)

- `pitch-white.pptx` current deck (12 slides, white, app blue accent): 1 title, 2 fines (3,357 sanctions +
  warnings, 61M lei fines 2024-Q1 2026, chart 25/26/10M, 184M lei confiscated), 3 UIT volume, 4 typing cost,
  5 sales vs purchases, 6 pipeline-mono.png, 7 review, 8 approval → driver, 9 accuracy 99.7%, 10 pricing,
  11 roadmap, 12 closing.
- `pitch-dark.pptx` old deck; `pipeline-mono.png`, `lean-canvas.png` (99.7%), `ui-light/` screenshots.
- `source/`: `build-white.js` (needs node_modules: pptxgenjs, react, react-icons, sharp; and the pptx
  skill's `apply_theme.js` via `PPTX_SKILL`), `pipeline-mono.html`, `canvas.html`, `screenshots/*.mjs`
  (CDP driver for headless Edge; login from `SHOT_EMAIL`/`SHOT_PASSWORD`). See `pitch/README.md`.
- Slides are exported for checking with PowerPoint COM (`$p.Slides.Item(i).Export(...)`); no LibreOffice here.

## Open decisions / questions for Krisztian

- **SmartBill line** (slide 12, slide 5, PITCH.md): "SmartBill declares what you sell" is a simplification.
  SmartBill builds the declaration from invoices the client issues; purchases may be possible by typing.
  Proposed: "SmartBill declares from the invoices you issue. [app name] declares from the invoices you
  receive." Not applied yet.
- 11 vs 12 languages (samples: DE FR RO HU IT PL ES NL PT SE CZ; M26 mocks mix French and English).
- Which invoice goes on stage: the demo list says "a real invoice", SHARED-BACKEND.md says fictitious data only.

## Team-wide state (from the repo, 5 Dec evening)

- All checks pass: backend 289 tests, frontend 56 tests, typechecks clean.
- MUST list is built end to end. Drivers have no login (driver picker; shortcut in GAPS).
- **The backend and the AI model are not wired together yet** (Krisztian, 5 Dec). The code path exists:
  Capture → `POST /shipments/:id/extract` → task `shipment-extract` → provider from `backend/.env`
  (`AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_MS`), but no running backend points at a model.
  `dc95833` removed mock data and `AI_PROVIDER=mock`, so the app cannot read documents until this is done.
- "Read documents" gives up after 60 s (`frontend/src/web/services/shipments.ts:108`) while Qwen takes
  21-74 s per document: asked Dávid in HANDOFFS.
- Shared backend on Dominik's laptop (`docs/SHARED-BACKEND.md`) not running yet; model on Roby's LM Studio.
- **Security:** `backend/credentials.txt` (commit `e856b28`, Dominik) holds the demo user's password in the
  public repo: tell Dominik to reset it (`npm run seed -- --reset`) and delete the file. Real invoices in
  `backend/eval/extract/real/` are public too (GAPS: remove before the demo; history keeps them).
- Still missing: app name (login says "HackApp"), backup video, demo rehearsal, forwarder interview.

## Local machine state

- My local DB has a test account `screens@shots.test` (password was in the old session scratchpad).
- Backend and web dev servers may still be running from `.claude/launch.json` (`backend`, `web`).
