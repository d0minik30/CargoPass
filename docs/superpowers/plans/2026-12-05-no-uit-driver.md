# "No UIT needed" on the driver app Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A ready trip whose load needs no declaration shows "No UIT needed" with the reason and can be marked Delivered, instead of "Waiting for the office" forever.

**Architecture:** `DriverTrip` mirrors the backend's `declarationNeeded`; `tripState` gains a `noUit` state that the badge, My trips card and Trip screen render. Delivered reuses `markDelivered`. Expiry reminders need nothing (they only plan trips with status `declared`).

**Tech Stack:** Expo / React Native, node --test.

**Spec:** `docs/FRONTEND-CHANGES.md` §1 (backend `b7b954e`), "Aron (driver app)". Approved by Aron 2026-12-05.

## Global Constraints

- "No UIT needed" = `status === "ready" && declarationNeeded?.required === false`. `declarationNeeded === null` is **not** "no UIT" (stays `waiting`).
- Colours, spacing, fonts only from `frontend/src/theme/tokens.ts`; status = icon + word; tap targets ≥ `MIN_TOUCH_SIZE`.
- `frontend/src/types.ts` is shared: say so in the commit message.
- No UIT block, QR, countdown, TRUCK CHANGED or expiry reminder on a `noUit` trip.

## Review Focus

- `declarationNeeded: null` on a ready trip → still "Waiting for the office", never "No UIT needed".
- `required === true` on a ready trip (office has not sent yet) → "Waiting for the office".
- A `noUit` trip after Delivered → "Delivered, waiting for the office" (status `delivered`), then "closed".
- Saved offline copy from before this change lacks the field (`undefined`) → treated like `null`.
- Delivered tapped twice / network error → "Not saved" banner as today, trip unchanged.

---

### Task 1: Type + state (with test)

**Files:**
- Modify: `frontend/src/types.ts` (`DriverTrip`)
- Modify: `frontend/src/screens/driver/tripState.ts` (imports with `.ts` so node can load it; `noUit` state; `TRIP_ORDER`)
- Create: `frontend/src/screens/driver/tripState.test.ts`

**Interfaces:**
- Produces: `DriverTrip.declarationNeeded: { required: boolean; reason: string } | null`; `TripState` includes `"noUit"`; `TRIP_ORDER.noUit === TRIP_ORDER.declared`.

- [ ] Test `tripState.test.ts`: ready + `{ required: false }` → `"noUit"`; ready + `null` → `"waiting"`; ready + `undefined` (old saved copy) → `"waiting"`; ready + `{ required: true }` → `"waiting"`; delivered + `{ required: false }` → `"delivered"`; `TRIP_ORDER.noUit === TRIP_ORDER.declared`.
- [ ] Run `cd frontend && npm test` → FAIL. Implement. Run → PASS. `npm run typecheck` passes.
- [ ] Commit: "Add declarationNeeded to DriverTrip and a noUit trip state (shared: types.ts)".

### Task 2: Badge, My trips card, Trip screen

**Files:**
- Modify: `frontend/src/components/StatusBadge.tsx` (`noUit`: "No UIT needed", check icon, success tone)
- Modify: `frontend/src/screens/driver/MyTripsScreen.tsx` (card: reason line instead of countdown)
- Modify: `frontend/src/screens/driver/TripDetailScreen.tsx` (notice + Delivered/confirm for `noUit`; header comment lists the state)

- [ ] Trip `noUit`: notice "No UIT needed for this load" + `declarationNeeded.reason`; Delivered button and the existing confirm box (both today gated on `declared`) also for `noUit`; no UIT block / truck change; "Add CMR / aviz photo" stays.
- [ ] `npm run typecheck` passes.
- [ ] Check on the Android emulator: the only seeded no-UIT shipment (`s-not-needed`) is closed, so the office (API) edits a `needs_review` one with a driver below 500 kg and 10,000 lei and approves it, no submit → phone shows "No UIT needed" + reason on card and Trip → Delivered → "Delivered, waiting" → office confirm → closed. Reset demo data after.
- [ ] Commit: "Show No UIT needed loads on the driver app; Delivered without a UIT".

### Task 3: Docs + push

- [ ] Tick the 4 "Aron (driver app)" boxes in `docs/FRONTEND-CHANGES.md` §1 with the commits.
- [ ] `docs/PROGRESS.md`: report at the top of Aron's section + summary row. `docs/GAPS.md`: any shortcut.
- [ ] Pull --rebase; backend typecheck + tests, mobile typecheck + tests; push; fix hashes in docs if the rebase changed them.
