# Test cases from a real e-Transport case (design, approved 2026-12-05)

## Why
We have one real case (Robi's contact): 4 French supplier invoices, the client's email, the 2 ANAF
notifications the accountant filed, her Excel. Real documents are not public anywhere. We need a
test set that looks like reality (for the AI reading) and has known answers (for grouping, checks,
XML), and the repo is **public**.

## Goals / non-goals / anti-goals
- Goal: 1 anonymised copy of the real case + 5 invented cases, each with documents (PDF + PNG),
  the request email, the correct answer and an XSD-valid XML.
- Non-goal: changing app code; measuring accuracy (Roby's task uses these later).
- Anti-goal: anything traceable to the real trade (names, CUIs, VAT ids, IBAN, emails, plates,
  addresses, product names, exact totals, weights, dates, document numbers); a real brand's look.

## Approaches
1. **Rebuild as HTML in the same layout, invented supplier, render to PDF/PNG** — picked: nothing
   real left, same pattern as `docs/etransport/demo-shipment/`.
2. Black out the real PDFs — rejected: text layer and real logo can leak.
3. JSON answers only — rejected: cannot test the AI reading.

## Design
- Folder `docs/etransport/test-cases/<case>/`: `invoice*.html` sources, `.pdf` + `.png` renders,
  `email.txt`, `expected.json` (what is on paper + the correct notification(s)), one
  `expected-declaration*.xml` per UIT (passes the ANAF XSD). Every document stamped "TEST DATA".
- Case 01 (anonymised real): fictional French supplier, 4 invoices, 2 delivery towns → 2 UITs, no
  CMR, traps kept: "RO…XX" CUI, NC from a letter legend, "X" non-goods lines, zero-value service
  line, French number format, net = gross, lines with one NC summed into one notification line,
  unit XPP. Numbers changed but internally consistent (sums, lei = EUR × rate).
- Cases 02-06 (invented): German invoice + CMR; Polish invoice with 2 NC codes; Hungarian invoice;
  below the 500 kg / 10,000 lei thresholds (no declaration); an invoice whose lines don't add up.
- Fictitious ids only: ANAF test CUIs and obviously fake VAT ids.
- Not committed until Krisztian reviews. The accountant's Claude skill stays out of the repo.

## Builder's calls
Rendering tool, exact numbers and product names, file naming inside the folder.
