# No-UIT loads, paper and field sources, goods notes: operator side (design)

Date: 2026-12-05 · Owner: Dávid (operator web) · Approved by Dávid in conversation

Inputs: `docs/FRONTEND-CHANGES.md` §1 (`b7b954e`) and §2 (`9c381c1`), the `5d88e80` FYI in
`docs/HANDOFFS.md`, and `docs/etransport/WORKFLOW.md` (§2 actors, Stage 6-7, §7 phase 1).

## Why

- Below 500 kg gross and 10,000 lei no declaration is needed; sending one wastes a UIT and the
  backend now refuses it (409 `NOT_NEEDED`). The operator must see the load go straight to the
  driver and close without ANAF.
- Papers reach the office from the buyer, the supplier, the carrier or the driver; a wrong value
  must be traceable to the paper or person that set it.
- WORKFLOW §7: "every assumption is a check on the Review screen". The goods notes (rows grouped,
  10 → 8 digits, net = gross, BNR rate, invoice total) are `ok`-level checks on `goods`, which
  Review never shows today.
- WORKFLOW §7 phase 1: one invoice per shipment, **any number of pages** (photos). Capture and
  Review show only the newest photo per paper type today.

## Goals / non-goals

- Goal: no-UIT loads never offer or attempt "Send to ANAF"; their stage is visible.
- Goal: every paper shows where it came from; every field group shows what set it.
- Goal: every goods note and warning is visible on Review.
- Goal: a multi-page invoice can be captured and paged through.
- Non-goal: several invoices per shipment, PDFs, split by address, trailer plate (WORKFLOW §7
  "later").
- Anti-goal: hiding an assumption the backend made.

## Approach

One sensible way: follow the backend contract in `FRONTEND-CHANGES.md`, keep the rules in small
pure modules with node tests, and make the screens thin.

## Design

1. **Types** (`frontend/src/types.ts`, shared): `ShipmentDocument.source?`, `addedBy?`, `addedAt?`;
   `Shipment.fieldSources?` as in `FRONTEND-CHANGES.md` §2.
2. **Pure rules** (`web/logic/sources.ts`, tested): a paper's source with the fallback rule
   (`byDriver && fromRoad === false` → driver_loading, `byDriver` → driver_road, else office);
   its label ("From the supplier · ana@… · 14:32", "From the driver at loading · Kovács István ·
   14:32", "From the road · …"); a field group's line ("from the CMR", "from the invoice",
   "typed by ana@…", "from the driver"); `formatUit` (`XXXX-XXXX-XXXX-XXXX`).
3. **No UIT needed** (`required === false`; `null` is not "no UIT"):
   - Review → Approve goes to ShipmentDetail, not Declaration.
   - ShipmentDetail: "On the driver's phone, no UIT needed" with the reason; Confirm delivery
     notes "No ANAF confirmation needed".
   - Declaration (if reached): the 409 `NOT_NEEDED` message, no retry.
   - Inbox "Approve all" sends only shipments that need a UIT.
   - Running "No UIT needed": open ones only, each with its stage (with the driver / delivered,
     confirm it); closed ones go to Closed.
4. **Sources on screen**: Capture has "Who sent it?" per slot (Office default, Buyer, Supplier,
   Carrier) sent as `source`; every paper (Capture, viewer, ShipmentDetail) shows its source
   label, replacing "From the driver". The papers card also counts `source === "driver_loading"`.
5. **Pages**: the invoice slot (and CMR, aviz) says "Add page" once it has one, with a page count;
   the viewer pages through all photos of the chosen paper ("Page 1 of 2").
6. **Review**: a quiet source line under each field group, tappable when it names a paper (opens
   that photo in the viewer); a "Notes" block in the Goods group lists every goods check, ok ones
   included.
7. **Small fixes from the WORKFLOW check**: the UIT shown as `XXXX-XXXX-XXXX-XXXX` on
   ShipmentDetail; the expired copy "Reject it and declare it again".

## Left to the builder

Exact copy within the rules (verb + object, no AI wording), layout inside each card.
