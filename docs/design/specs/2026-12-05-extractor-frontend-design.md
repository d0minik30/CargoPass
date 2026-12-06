# Extractor inputs on the operator side: PDF invoices, transport e-mail, trailer plate (design)

Date: 2026-12-05 · Owner: Dávid (operator web) · Approved by Dávid in conversation
Inputs: `docs/FRONTEND-CHANGES.md` §3 (backend `0cec0b1`), `docs/etransport/WORKFLOW.md` §7.

## Why

Most invoices reach the office as PDF e-mails, and the buyer's transport e-mail names the carrier,
truck and trailer plates, the date and the border crossing (WORKFLOW Stage 2). The backend now
reads both; the operator app cannot give it either.

## Goals / non-goals

- Goal: upload a PDF invoice next to photos; open a stored PDF.
- Goal: paste the transport e-mail (with who sent it), see it, remove it; Read documents works with
  only the e-mail.
- Goal: trailer plate on Review; "from the transport e-mail" as a source; the new warnings and
  messages visible.
- Non-goal: PDF upload on Android (web demo; logged in GAPS); several invoices per shipment.

## Design

1. `types.ts` (shared): `transport.trailerPlate?`, `Shipment.transportRequest?`, `"request"` in
   `FieldSource.from`, `"transport.trailerPlate"` in `FieldSourceKey`.
2. `web/services/shipments.ts`: `addDocument(id, kind, file, source?)` where `file` is
   `{ imageBase64 }` or `{ pdfBase64 }`; `setTransportRequest(id, text, source?)`;
   `fetchDocument(uri)` returns `{ type: "image", dataUrl }` or `{ type: "pdf", blobUrl }` by the
   response's content-type (replaces `fetchDocumentImage`).
3. Capture: "Add PDF" next to the photo button (web: the browser's file chooser, `accept=
   "application/pdf"`); the 400 `UNSUPPORTED_FILE` message shows in the existing error banner.
4. Thumbnails and viewer: a PDF shows a "PDF" tile with "Open PDF" (opens the blob URL in a new
   tab); images as today.
5. `TransportEmailBox` component, used on Capture and Review (draft / in review): paste field,
   "Who sent it?" (Buyer default), Save; stored state collapsed with source · who · when, "Show"
   to expand, "Remove". Read documents is enabled with only an e-mail.
6. Review: "Trailer plate" next to the truck plate (optional, sent in the transport PATCH);
   `fieldSourceLine({ from: "request" })` → "from the transport e-mail" (not a paper link);
   409 `NO_TEXT` shows its message on Read documents.

## Left to the builder

Copy within the rules (verb + object, no AI wording), layout inside the box.
