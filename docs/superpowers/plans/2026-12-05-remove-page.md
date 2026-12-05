# Remove page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the office removes a wrong page from a draft / in-review shipment, from Review's viewer or Capture.

**Architecture:** one service call, one shared confirm button component, used by `DocumentViewer` (page on
screen) and `CaptureScreen` (newest page of a paper). Screens own the refreshed `Shipment` and the
"Page removed" note.

**Tech Stack:** Expo / React Native web, TypeScript, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-05-remove-page-design.md`

## Global Constraints
- Route: `DELETE /shipments/:id/documents/:documentId`, answers the `Shipment`; 409 `WRONG_STATUS` outside draft / needs_review.
- Only draft and needs_review show the remove controls.
- Colours, spacing, fonts only from `theme/tokens.ts`; every text in both `webEn` and `webRo`.
- Confirm copy: "Remove this page? It cannot be undone." · after: "Page removed. Fields already read from it stay: check them, or read the documents again."

## Review Focus
- Removing the last page of the paper on screen: viewer must fall back to another paper or "No documents", not crash (`index` = -1).
- Removing page 3 of 3 while on page 3: viewer shows page 2, not an empty frame.
- Double-click on Remove: one request only (button busy/disabled while waiting).
- 409 because the shipment moved on meanwhile: server message shown, page list unchanged.
- Switching page or paper while the confirm row is open: the row closes (it must not delete a different page than the one asked about).

---

### Task 1: Service, status rule, strings, confirm button

**Files:**
- Modify: `frontend/src/web/services/shipments.ts` (after `addDocument`)
- Create: `frontend/src/web/logic/pages.ts`, `frontend/src/web/logic/pages.test.ts`
- Create: `frontend/src/web/components/RemovePageButton.tsx`
- Modify: `frontend/src/web/i18n/strings.ts` (new `pages` group in both lists)

**Interfaces:**
- Produces: `removeDocument(id: string, documentId: string): Promise<Shipment>`;
  `canRemovePages(status: ShipmentStatus): boolean`;
  `<RemovePageButton label={string} onRemove={() => Promise<void>} />` (shows confirm row, busy state, its own danger Banner with `errorMessage(caught)`; resets when its `key` changes);
  strings `t.pages.{removePage, removeLastPage, confirm, remove, removed, couldNotRemove}`.

- [ ] **Step 1: failing test** `pages.test.ts`: `canRemovePages("draft") === true`, `("needs_review") === true`, `("ready") === false`, `("declared") === false`.
- [ ] **Step 2:** `cd frontend && npm test` → FAIL (module missing).
- [ ] **Step 3:** implement `canRemovePages`; `removeDocument` via `apiRequest("DELETE", path(id, `/documents/${encodeURIComponent(documentId)}`))`; strings; `RemovePageButton`.
- [ ] **Step 4:** `npm test && npm run typecheck` → PASS.

### Task 2: Review viewer

**Files:** Modify `frontend/src/web/components/DocumentViewer.tsx`, `frontend/src/web/screens/ReviewScreen.tsx`

**Interfaces:** Consumes Task 1. `DocumentViewer` gains optional `onRemove?: (documentId: string) => Promise<void>`; absent → no button.

- [ ] **Step 1:** viewer renders `<RemovePageButton key={active.id} label={t.pages.removePage} onRemove={() => onRemove(active.id)} />` under `PaperLabel` when `onRemove` is set; clamp `index` so removing the shown last page shows the previous one.
- [ ] **Step 2:** Review passes `onRemove` only when `canRemovePages(shipment.status)`; it sets `shipment` from `removeDocument` and shows `t.pages.removed` as an info Banner above the viewer.
- [ ] **Step 3:** `npm run typecheck` → PASS.

### Task 3: Capture

**Files:** Modify `frontend/src/web/screens/CaptureScreen.tsx`

- [ ] **Step 1:** on a paper with pages and `canRemovePages(shipment.status)`, add `<RemovePageButton key={newest.id} label={t.pages.removeLastPage} onRemove=… />` after the add buttons; on success `setShipment(...)` and show `t.pages.removed`.
- [ ] **Step 2:** `npm run typecheck` → PASS. Browser: remove a page on Capture and in Review, Cancel, and a 409 (approved shipment via an old tab).
- [ ] **Step 3:** docs (PROGRESS Dávid section "by Aron", tick GAPS line 113 and FRONTEND-CHANGES §4), checks, commit, push.
