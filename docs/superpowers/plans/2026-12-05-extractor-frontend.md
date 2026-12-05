# Extractor Inputs (operator side) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The operator app uploads PDF invoices, takes the buyer's transport e-mail, shows the trailer plate and the e-mail as a source, and surfaces the extractor's new messages (backend `0cec0b1`).

**Architecture:** Thin service calls over Dominik's routes; one new shared component (`TransportEmailBox`); the pure source wording stays in `operator/sources.ts` (tested). Contract: `docs/FRONTEND-CHANGES.md` §3.

**Tech Stack:** Expo SDK 58 (web + Android), React Native, TypeScript strict, `node --test`, tokens from `frontend/src/theme/tokens.ts`.

**Spec:** `docs/superpowers/specs/2026-12-05-extractor-frontend-design.md`

## Global Constraints

- Operator app only (`screens/operator`, `services/shipments.ts`, `operator/*`, `components` as needed). `frontend/src/types.ts` is shared: name it in the commit. Never edit backend or Aron's files.
- Tokens only; status = icon + word; targets ≥ `MIN_TOUCH_SIZE`; buttons verb + object; no AI wording; design-taste-frontend rules.
- Every push: pull --rebase; **if `package.json` changed, `npm ci` first (stop the local backend first)**; backend typecheck + test, mobile typecheck + test, each its own exit code; push **only if all four exit 0**. Same push: tick `FRONTEND-CHANGES.md` §3 and the `HANDOFFS.md` §3 line with the commit, `PROGRESS.md` report, `GAPS.md` lines. Commits authored by Dávid, no AI trailer.

## Review Focus

1. **A PDF that is really a scan** → Read documents answers 409 `NO_TEXT`; the message ("upload a photo") shows, no blank screen. Checked live (any text-less PDF).
2. **A non-PDF file renamed `.pdf`** → 400 `UNSUPPORTED_FILE` message in Capture's banner. Checked live.
3. **Only the e-mail, no papers** → Read documents is enabled and works. Checked live.
4. **Trailer plate left empty / unchanged** → the PATCH leaves it out and the stored one is kept. Checked live.
5. **A `from: "request"` source** reads "from the transport e-mail" and is **not** a paper link (its `documentId` is `"request"`, not a document). Pinned in Task 1.

---

### Task 1: Types and service calls

**Files:** Modify `frontend/src/types.ts` (shared), `frontend/src/services/shipments.ts`, `frontend/src/operator/sources.ts`; Test `frontend/src/operator/sources.test.ts`.

**Interfaces (Produces):**
- types: `transport.trailerPlate?: string | null`; `Shipment.transportRequest?: { text: string; source: "buyer" | "supplier" | "carrier" | "office"; addedBy: string; addedAt: string } | null`; `FieldSource.from` gains `"request"`; `FieldSourceKey` gains `"transport.trailerPlate"`.
- `addDocument(id, kind, file: { imageBase64: string } | { pdfBase64: string }, source?)` (body carries exactly one of the two).
- `setTransportRequest(id: string, text: string, source?: OfficeSource): Promise<Shipment>` → `POST /shipments/:id/request`.
- `fetchDocument(uri: string): Promise<{ type: "image"; dataUrl: string } | { type: "pdf"; blobUrl: string }>` (branch on the response's `content-type`; replaces `fetchDocumentImage`, keeps its 401 retry and `data:` passthrough).
- `fieldSourceLine({ from: "request" })` → `"from the transport e-mail"`.

- [ ] **Step 1: Failing test** in `sources.test.ts`: `fieldSourceLine({ from: "request", documentId: "request" })` → `"from the transport e-mail"`.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement types, service calls, the source wording; update `CaptureScreen` / `DocumentViewer` call sites to the new signatures (images only for now). **Step 4:** `npm test` PASS, typecheck 0.
- [ ] **Step 5: Commit** `Add PDF upload, transport e-mail and trailer plate to the service (shared: types.ts)`.

### Task 2: PDF on Capture and in the viewer

**Files:** Modify `screens/operator/CaptureScreen.tsx`, `components/DocumentViewer.tsx`; Create `services/pickPdf.ts` (web file chooser).

- [ ] **Step 1:** `pickPdfBase64(): Promise<string | null>` — on web, a hidden `<input type="file" accept="application/pdf">` read with `FileReader` as a data URL; `null` on cancel; on other platforms `null` with a `shortcut:` comment (Android: photos only).
- [ ] **Step 2:** Capture: "Add PDF" button per slot (web only), uses that slot's "Who sent it?"; the backend's message shows in the existing error banner (e.g. `UNSUPPORTED_FILE`). Thumbnails: a PDF shows a "PDF" tile (document icon + "PDF").
- [ ] **Step 3:** DocumentViewer: when the shown page is a PDF, a tile with "PDF" and an **Open PDF** button (`window.open(blobUrl)` on web); zoom disabled; images as today.
- [ ] **Step 4:** typecheck 0, tests pass, web export 0. **Step 5: Verify live:** upload `backend/eval/extract/invoice-lumiere.pdf` as the invoice → slot shows the PDF tile → Open PDF opens it; upload a `.txt` renamed `.pdf` → `UNSUPPORTED_FILE` message.
- [ ] **Step 6: Commit** `Upload and open PDF invoices`.

### Task 3: Transport e-mail box

**Files:** Create `components/TransportEmailBox.tsx`; Modify `screens/operator/CaptureScreen.tsx`, `screens/operator/ReviewScreen.tsx`.

**Interfaces:** `TransportEmailBox({ shipment, onSaved: (s: Shipment) => void })`.

- [ ] **Step 1:** The box (status `draft` / `needs_review` only): multi-line paste field (`AppTextField multiline`, 20,000 chars max), "Who sent it?" chips (Buyer default, Supplier, Carrier, Office), **Save e-mail**; when stored: source label + who + time (reuse `paperLabel`-style words: "From the buyer · ana@… · 14:32"), the first lines collapsed with **Show all** / **Show less**, **Replace e-mail** and **Remove e-mail** (sends empty text). Errors (e.g. 409 `WRONG_STATUS`) in a banner.
- [ ] **Step 2:** Capture: the box under the slots; **Read documents** enabled when there is a paper **or** a stored e-mail; 409 `NO_TEXT` shows its message in the existing read-error state.
- [ ] **Step 3:** Review: the box in the Documents group.
- [ ] **Step 4:** typecheck 0, tests pass, web export 0. **Step 5: Verify live:** paste `backend/eval/extract/email-lumiere.txt` (Buyer) → saved, collapsed, Remove works; save again → Read documents with only the e-mail works.
- [ ] **Step 6: Commit** `Paste the buyer's transport e-mail on Capture and Review`.

### Task 4: Trailer plate and the e-mail source on Review

**Files:** Modify `screens/operator/ReviewScreen.tsx`.

- [ ] **Step 1:** "Trailer plate · Număr remorcă" field after the truck plate, saved in the transport PATCH only when changed (left out otherwise); its check on `transport.trailerPlate` at the field; a source line "Trailer plate from the transport e-mail" via `fieldSources["transport.trailerPlate"]`.
- [ ] **Step 2:** Source lines whose `from` is `"request"` render as plain text (not a paper link).
- [ ] **Step 3:** typecheck 0, tests pass, web export 0. **Step 4: Verify live** (the full brief check): new shipment, PDF invoice + pasted e-mail → Read documents → trailer plate `HUXYZ987` and border `38` appear with "from the transport e-mail"; border warnings show at the picker and clear after picking; `documents` / `transport.date` / `transport.plate` warnings and the Romanian-names goods note show.
- [ ] **Step 5: Commit** `Show the trailer plate and the transport e-mail as a source on Review`.

### Task 5: Docs and push

- [ ] Tick `FRONTEND-CHANGES.md` §3 Dávid items and the `HANDOFFS.md` §3 line with commits; `PROGRESS.md` report + summary row; `GAPS.md`: PDF upload is web-only (shortcut). Pull, `npm ci` if needed, four checks, push only if all exit 0; fix rebased hashes in the docs.
