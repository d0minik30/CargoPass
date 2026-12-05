# No-UIT Loads, Sources and Goods Notes (operator side) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The operator app follows backend `b7b954e` (no-UIT loads), `9c381c1` (paper and field sources) and `5d88e80` (goods notes), and handles multi-page papers (WORKFLOW §7 phase 1).

**Architecture:** Rules live in two pure, node-tested modules (`operator/sources.ts`, `operator/inbox.ts`); screens stay thin. The backend contract is `docs/FRONTEND-CHANGES.md` §1-§2.

**Tech Stack:** Expo SDK 58 (web + Android), React Native, TypeScript strict, `node --test`, tokens from `frontend/src/theme/tokens.ts`.

**Spec:** `docs/superpowers/specs/2026-12-05-sources-no-uit-design.md`

## Global Constraints

- Operator app only (`screens/operator`, `services/shipments.ts`, `operator/*`, operator components). `frontend/src/types.ts` is shared: name it in the commit. Never edit backend files or Aron's.
- Tokens only; status = icon + word; targets ≥ `MIN_TOUCH_SIZE`; buttons verb + object; no AI wording; design-taste-frontend rules for UI.
- "No UIT needed" means `declarationNeeded?.required === false`; `null` is **not** "no UIT".
- Tested modules import runtime modules with `.ts`.
- Every push: pull --rebase; backend typecheck + test; mobile typecheck + test, each its own exit code. Same push: tick `FRONTEND-CHANGES.md` and `HANDOFFS.md` items with the commit, `PROGRESS.md` report, `GAPS.md` lines. Commits authored by Dávid, no AI trailer.

## Review Focus

1. **"Approve all" with a no-UIT load among the clean ones**: it is approved, never submitted, no error banner. Pinned in Task 2 (`needsUit`) and checked live in Task 3.
2. **`declarationNeeded: null`** (not worked out yet) behaves like "needs a UIT" everywhere. Pinned in Task 2.
3. **An old paper with no `source`** gets the fallback label (driver at loading / road / office). Pinned in Task 1.
4. **A field never set by any source** (no `fieldSources` entry) shows no source line, never "from undefined". Pinned in Task 1.
5. **A two-page invoice**: both pages kept, the viewer pages through them, Read documents still works. Checked live in Task 4.

---

### Task 1: Source rules and UIT format

**Files:** Modify `frontend/src/types.ts` (shared); Create `frontend/src/operator/sources.ts`; Test `frontend/src/operator/sources.test.ts`.

**Interfaces (Produces):**
- types: `DocumentSource = "buyer" | "supplier" | "carrier" | "office" | "driver_loading" | "driver_road"`; `ShipmentDocument` gains `source?: DocumentSource; addedBy?: string; addedAt?: string; fromRoad?: boolean`; `FieldSource = { from: "invoice" | "cmr" | "aviz" | "driver" | "operator"; documentId?: string | null; by?: string | null; at?: string | null }`; `Shipment.fieldSources?: Partial<Record<FieldSourceKey, FieldSource>>` with `FieldSourceKey` = the eight keys of `FRONTEND-CHANGES.md` §2.
- `paperSource(d: ShipmentDocument): DocumentSource`
- `paperLabel(d: ShipmentDocument): string` (time as `HH:MM` local; parts joined by " · ", empty parts left out)
- `fieldSourceLine(s: FieldSource | undefined): string | null`
- `formatUit(uit: string): string`

- [ ] **Step 1: Write the failing tests:**
  - `paperSource` fallback: `{byDriver:true, fromRoad:false}` → `"driver_loading"`; `{byDriver:true}` → `"driver_road"`; `{}` → `"office"`; an explicit `source:"supplier"` wins.
  - `paperLabel({source:"supplier", addedBy:"ana@x.ro", addedAt:"2026-12-05T14:32:00"})` → `"From the supplier · ana@x.ro · 14:32"`; `{source:"driver_loading", addedBy:"Driver Kovács István", addedAt:…}` → `"From the driver at loading · Kovács István · 14:32"` (the `"Driver "` prefix dropped); `{byDriver:true}` (no time) → `"From the road"`; `{}` → `"From the office"`.
  - `fieldSourceLine`: `{from:"cmr"}` → `"from the CMR"`; `{from:"invoice"}` → `"from the invoice"`; `{from:"aviz"}` → `"from the delivery note"`; `{from:"operator", by:"ana@x.ro"}` → `"typed by ana@x.ro"`; `{from:"driver"}` → `"from the driver"`; `undefined` → `null`.
  - `formatUit("6A1C2J4C97076297")` → `"6A1C-2J4C-9707-6297"`; a string that isn't 16 characters comes back unchanged.
- [ ] **Step 2: Run** `cd frontend && npm test` → the new tests FAIL.
- [ ] **Step 3: Implement** the types and `sources.ts`.
- [ ] **Step 4: Run** `npm test` → PASS; `npm run typecheck` → exit 0.
- [ ] **Step 5: Commit** `Add paper and field source rules (shared: types.ts)`.

### Task 2: Inbox rules for no-UIT loads and driver papers

**Files:** Modify `frontend/src/operator/inbox.ts`; Test `frontend/src/operator/inbox.test.ts`.

**Interfaces (Produces):** `needsUit(s: Shipment): boolean` (`declarationNeeded?.required !== false`); `running.notNeeded` = no-UIT shipments that are **not** `closed`; closed no-UIT ones join `running.closed`; the papers card also counts documents with `paperSource(d) === "driver_loading"`.

- [ ] **Step 1: Write the failing tests:** `needsUit` true for `required: true` and for `declarationNeeded: null`, false for `required: false`; a `closed` no-UIT shipment is in `running.closed`, not in `notNeeded`; a `ready` no-UIT shipment is in `notNeeded`; a draft whose document has `source: "driver_loading"` (no `byDriver`) makes a papers card.
- [ ] **Step 2: Run** `npm test` → FAIL. **Step 3: Implement.** **Step 4:** `npm test` PASS, typecheck 0.
- [ ] **Step 5: Commit** `Keep only open no-UIT loads in Running; count driver papers by source`.

### Task 3: No-UIT flow on the screens

**Files:** Modify `screens/operator/ReviewScreen.tsx`, `ShipmentDetailScreen.tsx`, `DeclarationScreen.tsx`, `InboxScreen.tsx`.

**Interfaces (Consumes):** Task 2's `needsUit`; `ApiError.code`.

- [ ] **Step 1:** Review → Approve: `navigation.navigate(needsUit(s) ? "Declaration" : "ShipmentDetail", …)` using the shipment returned by `approveShipment`.
- [ ] **Step 2:** ShipmentDetail: when `!needsUit(s)`, a notice with icon + "On the driver's phone, no UIT needed" and the reason; under Confirm delivery, "No ANAF confirmation needed". The UIT card uses `formatUit`; the expired banner reads "The goods were never confirmed as delivered. Reject it and declare it again."
- [ ] **Step 3:** Declaration: on `ApiError` with code `NOT_NEEDED`, show its message and a "Open shipment" button (no "Try again").
- [ ] **Step 4:** Inbox: `approveAndSend` submits only `ready` shipments where `needsUit`; the "No UIT needed" section shows each row's stage ("With the driver" when `ready`, "Delivered, confirm it" when `delivered`).
- [ ] **Step 5: Run** typecheck 0, tests pass, web export 0.
- [ ] **Step 6: Verify live** (controller): the seeded `s-not-needed` is `closed`; make a no-UIT load by editing a clean shipment's goods below 500 kg and 10,000 lei on Review, approve it → ShipmentDetail notice, no Declaration; "Approve all" with one such load → no error banner; driver Delivered → Confirm → closed with the note. Log in `PROGRESS.md`.
- [ ] **Step 7: Commit** `Handle loads that need no UIT`.

### Task 4: Sources and pages on Capture and in the viewer

**Files:** Modify `services/shipments.ts`, `screens/operator/CaptureScreen.tsx`, `components/DocumentViewer.tsx`, `screens/operator/ShipmentDetailScreen.tsx`; remove `components/FromDriver.tsx` once unused.

**Interfaces:** `addDocument(id, kind, image, source?: "buyer" | "supplier" | "carrier" | "office")` sends `source` only when given; `DocumentViewer({ documents, focusId?: string })` shows all photos of the chosen paper type with "Page n of m" and opens `focusId`'s paper and page when given.

- [ ] **Step 1:** `addDocument` gains `source`.
- [ ] **Step 2:** Capture: per slot a "Who sent it?" choice (Office, Buyer, Supplier, Carrier; chips like FieldRow's), used for that slot's uploads; once a slot has a photo its button reads "Add page" and the hint shows "2 pages"; each slot shows the newest photo's `paperLabel`.
- [ ] **Step 3:** DocumentViewer: tabs per paper type as today; within a type, previous / next page buttons and "Page n of m"; under the tabs the shown photo's `paperLabel`; `focusId` support.
- [ ] **Step 4:** ShipmentDetail Documents list uses `paperLabel` per row; delete `FromDriver.tsx`.
- [ ] **Step 5: Run** typecheck 0, tests pass, web export 0.
- [ ] **Step 6: Verify live:** a new shipment, invoice from "Supplier" (two pages: demo invoice twice), CMR from "Carrier" → labels on Capture → Read documents → viewer shows "Page 1 of 2" and the labels; a driver's papers draft still shows "From the driver at loading · Kovács István".
- [ ] **Step 7: Commit** `Show where each paper came from and page through multi-page papers`.

### Task 5: Field sources and goods notes on Review

**Files:** Modify `screens/operator/ReviewScreen.tsx` (and `FieldRow.tsx` only if a small "source line" slot is needed).

**Interfaces (Consumes):** `fieldSourceLine`, `DocumentViewer`'s `focusId`.

- [ ] **Step 1:** Under the Partner, Goods, Transport (plate, carrier, date) and Route (address, border) groups, the quiet source line from `fieldSources` (muted, icon + text); when it names a paper with a `documentId`, it is a link-style button that sets the viewer's `focusId` (on narrow screens it scrolls the viewer into view).
- [ ] **Step 2:** A "Notes" block at the top of the Goods group listing every check whose field is `goods` or starts with `goods.`, ok ones included (ok: muted with a check icon; warning: warning icon; error: error icon).
- [ ] **Step 3: Run** typecheck 0, tests pass, web export 0.
- [ ] **Step 4: Verify live:** Read documents on a new shipment → Notes show the backend's goods notes (grouping, NC length, net = gross, BNR rate when EUR); source lines read "from the invoice" / "from the CMR"; editing the plate turns its line into "typed by user@hackapp.test"; tapping "from the CMR" shows the CMR in the viewer.
- [ ] **Step 5: Commit** `Show field sources and every goods note on Review`.

### Task 6: Docs and push

- [ ] Tick the Dávid items in `docs/FRONTEND-CHANGES.md` §1 and §2 and the three FYI lines in `docs/HANDOFFS.md` with their commits; `PROGRESS.md` report; `GAPS.md` lines for anything deferred; pull --rebase, all four checks, push; fix rebased hashes in the docs in a follow-up push if they changed.
