# Driver Papers (operator side) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a driver's photos start a draft, the operator sees a "New papers" card, opens Capture with the photos in place, reads, reviews and sends; driver photos are labelled "From the driver" everywhere the operator sees documents.

**Architecture:** One pure rule in `operator/inbox.ts` (new card kind `papers`, node-tested), thin screen changes in Inbox, Capture, DocumentViewer and ShipmentDetail. The backend route that creates the draft is Dominik's (`HANDOFFS.md`); until it lands, the rule is proven by tests and the screens by a draft built through the existing routes.

**Tech Stack:** Expo SDK 58 (web + Android), React Native, TypeScript strict, `node --test`, tokens from `frontend/src/theme/tokens.ts`.

**Spec:** `docs/superpowers/specs/2026-12-05-driver-papers-design.md`

## Global Constraints

- Stay in the operator app; never edit backend files or Aron's (`screens/driver/*`, `services/driver.ts`, `StatusBadge`, `UitCountdown`, `uitValidity`). `frontend/src/types.ts` is shared: one small edit, named in the commit.
- Colours, spacing, fonts only from `tokens.ts`; status = icon + word; targets ≥ `MIN_TOUCH_SIZE`; buttons verb + object; no AI wording; no invented numbers.
- Tested modules import runtime modules with the `.ts` extension.
- Every push: `git pull --rebase origin main`, then `cd backend && npm run typecheck && npm test`, `cd frontend && npm run typecheck && npm test`, each with its own exit code; push only if all pass. Same push: `PROGRESS.md` report, `HANDOFFS.md` ticks/asks, `GAPS.md` lines. Commits authored by Dávid, no AI trailer.

## Review Focus

1. **A draft the operator started and abandoned** (no driver photos) must not show a papers card (it stays hidden, per `GAPS.md`). Pinned in Task 1.
2. **Driver not in the drivers list** (renamed, list failed to load): the card still shows, titled with the plate only. Pinned in Task 1.
3. **One photo** reads "1 photo from the road", not "1 photos". Pinned in Task 1.
4. **Driver photos and office photos on one shipment** (operator adds the emailed invoice): the slot shows the newest; only documents with `byDriver: true` carry the label. Pinned in Task 2 (manual check).
5. **After Read documents the draft becomes `needs_review`**: the papers card disappears and the usual fix/check/clean card takes over, with no duplicate. Pinned in Task 1.

---

### Task 1: Papers card rule

**Files:**
- Modify: `frontend/src/types.ts` (shared: `ShipmentDocument` gains `byDriver?: boolean`)
- Modify: `frontend/src/operator/inbox.ts`
- Test: `frontend/src/operator/inbox.test.ts`

**Interfaces:**
- Produces: `InboxKind` gains `"papers"`; `deriveInbox(shipments, now?, driverName?: (id: string) => string | undefined)`. A papers card: `{ kind: "papers", shipmentIds: [id], title, reason }`. `ORDER` starts with `"papers"`.

- [ ] **Step 1: Write the failing tests** (build drafts from `byId("s-demo")` with `status: "draft"`, `driverId: "d-1"`, `transport.plate: "AR21MKT"`, `checks: []`):
  - `driver photos on a draft make a papers card first`: documents `[{id:"a",kind:"cmr",uri:"/x",byDriver:true},{id:"b",kind:"aviz",uri:"/y",byDriver:true}]`, `driverName = () => "Kovács István"` → `needsYou[0].kind === "papers"`, `title === "New papers from Kovács István · AR21MKT"`, `reason === "2 photos from the road"`.
  - `one photo reads singular`: one byDriver document → `reason === "1 photo from the road"`.
  - `unknown driver falls back to the plate`: no `driverName` → `title === "New papers · AR21MKT"`.
  - `a draft without driver photos has no card`: same draft, documents without `byDriver` → `needsYou.length === 0`.
  - `once read, the papers card gives way`: same shipment with `status: "needs_review"` and the s-demo checks → no `papers` card, one `fix` card.
- [ ] **Step 2: Run** `cd frontend && npm test` → the new tests FAIL.
- [ ] **Step 3: Implement** the type field, the `papers` kind (status `draft` and ≥ 1 `byDriver` document; count = number of `byDriver` documents; reuse `plural`), the optional `driverName` parameter, `ORDER` with `papers` first.
- [ ] **Step 4: Run** `npm test` → PASS; `npm run typecheck` → exit 0.
- [ ] **Step 5: Commit** `Add the papers card rule for driver photos (shared: types.ts)`.

### Task 2: Inbox card and Capture

**Files:**
- Modify: `frontend/src/screens/operator/InboxScreen.tsx`, `frontend/src/screens/operator/CaptureScreen.tsx`, `frontend/src/components/DocumentViewer.tsx`

**Interfaces:**
- Consumes: Task 1's `deriveInbox(..., driverName)` and `papers` kind; existing `listDrivers()`.

- [ ] **Step 1: Inbox:** load drivers once with `listDrivers()` (failure is fine: no names), pass `driverName` to `deriveInbox`. Papers card: tag icon + word "Papers" (accent tone, like CHECK), heading = `card.title`, reason, button **"Open papers"** → `Capture` with the shipment id.
- [ ] **Step 2: Capture:** a slot whose newest document has `byDriver: true` shows the note "From the driver" under its label (muted text + a small icon). Everything else unchanged: the operator can replace a slot or add the emailed invoice; Read documents as today.
- [ ] **Step 3: DocumentViewer:** when the active document has `byDriver: true`, show "From the driver" beside the tabs (muted, icon + word).
- [ ] **Step 4: Run** `npm run typecheck` → exit 0; `npm test` → PASS; `npx expo export --platform web --output-dir <scratch>` → exit 0.
- [ ] **Step 5: Verify by hand** (controller, browser). Now: a draft the operator started shows no card, and Capture / Review look unchanged. Once Dominik's route lands (`byDriver` only comes from it): driver sends two photos → "New papers from Kovács István · <plate>" card → Open papers → both slots say "From the driver" → Read documents → Review shows the label in the viewer. Log both in `PROGRESS.md`.
- [ ] **Step 6: Commit** `Show driver papers in the Inbox and on Capture`.

### Task 3: Driver photos on ShipmentDetail

**Files:**
- Modify: `frontend/src/screens/operator/ShipmentDetailScreen.tsx`

- [ ] **Step 1: Implement** a "Documents" card (before Timeline): one row per document, newest first per kind, label from `DOCUMENT_LABEL` (exported by `DocumentViewer`), plus "From the driver" (icon + word) for `byDriver: true`. No images here; the row names the paper.
- [ ] **Step 2: Run** `npm run typecheck` → exit 0; web export → exit 0.
- [ ] **Step 3: Commit** `List the shipment's documents on the detail screen`; in the same push tick Dominik's handoff "Driver photos are documents with `byDriver: true` (show them on ShipmentDetail)" in `HANDOFFS.md` with this commit.
