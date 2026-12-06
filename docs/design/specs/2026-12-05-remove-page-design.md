# Remove page (operator web) — design

Approved by Aron, 2026-12-05 (covering Dávid's area until 19:40).

## Why
The office must be able to drop a wrong page (blurry photo, wrong paper in a slot) before a shipment
is approved. Closes Dávid's GAPS line ("no way to remove a wrong page") and FRONTEND-CHANGES §4.

## Constraints
- Backend: `DELETE /shipments/:id/documents/:documentId`, draft / needs_review only (else 409
  `WRONG_STATUS`), answers the `Shipment`. Fields already read and their `fieldSources` stay.
- Capture shows only the newest page per paper; Review's `DocumentViewer` pages through all of them.
- No confirm dialog in the app; `Alert` does not work on web.

## Approaches
- **Picked:** Review viewer removes the page on screen; Capture removes the newest page of a paper.
- Not picked: a per-page thumbnail row on Capture (+20 min, not needed for the demo).

## Design
1. Review viewer: "Remove page" by the page counter, only while draft / needs_review.
2. Capture: "Remove last page" next to "Add page" on a paper with pages.
3. Confirm inline: the button becomes "Remove this page? It cannot be undone." + Remove (danger) / Cancel.
4. After removal: list refreshes; note "Page removed. Fields already read from it stay: check them,
   or read the documents again."
5. Errors (409 and others): server message in the danger Banner.
6. Code: `removeDocument()` in `web/services/shipments.ts`, `onRemove` prop on `DocumentViewer`,
   texts in both word lists.

## Left to the builder
Exact placement and spacing, following tokens.
