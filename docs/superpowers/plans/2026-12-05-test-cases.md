# Test cases Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 1 anonymised real case + 5 invented cases in `docs/etransport/test-cases/`, each with documents, request email, ground truth and XSD + Schematron-valid XML.

**Architecture:** Hand-written HTML per document (each supplier looks different), rendered to PDF/PNG by headless Edge (`render.ps1`). Ground truth in `expected.json`; one XML per expected UIT. A backend vitest file checks every XML with the existing `validateDeclaration` and checks that `expected.json` adds up.

**Tech Stack:** HTML/CSS, Edge headless, vitest, `backend/src/modules/anaf/validator.ts`.

**Spec:** `docs/superpowers/specs/2026-12-05-test-cases-design.md`

## Global Constraints

- Repo is public: no real name, CUI, VAT id, IBAN, email, plate, address, product name, document number, exact total, weight or date from the real case.
- Ids: declarant CUI `90000650`, carrier CUI `90000669` (ANAF test CUIs); foreign VAT ids obviously fake (`FR00123456789`, `DE000000001`…).
- Every document carries a visible "TEST DATA" mark.
- Nothing is committed until Krisztian reviews (no `git add`/`commit` steps).
- Exchange rates are APPROXIMATED placeholders, written in `expected.json` (EUR 5.0850, PLN 1.1900).

## Review Focus

1. Case 01's grouping: 4 invoices → 2 notifications by delivery address, one line per NC per notification — test asserts notification quantity/weight/value equal the sum of that destination's goods lines.
2. Non-goods lines (transport "X" lines, zero-value service line) must not be counted — test sums only lines with `goods: true`.
3. Value in lei = EUR × rate, rounded to 2 decimals per line — test recomputes it.
4. Below-threshold case has `declarationNeeded: false` and no XML — test asserts no XML file in that folder.
5. Case 06 (total doesn't add up) expects an error, not an XML — test asserts `sum(lines) ≠ printed total` and no XML.

---

### Task 1: Case 01, anonymised real case

**Files:** Create `docs/etransport/test-cases/01-fr-two-destinations/`: `source/invoices-brasov.html` (2 invoices + 1 terms page, page breaks), `source/invoices-sibiu.html` (2 invoices), `email.txt`, `expected.json`, `expected-declaration-brasov.xml`, `expected-declaration-sibiu.xml`.

**Interfaces — produces `expected.json` shape used by Task 4:**
```json
{ "what": "...", "label": "DERIVED from a real case, anonymised",
  "rate": { "currency": "EUR", "ron": 5.085 },
  "on_paper": { "invoices": [ { "number": "...", "printed_total": 0, "printed_total_kg": 0, "deliver_to": "brasov",
      "lines": [ { "ref": "...", "description": "...", "cn_code": "9405423990", "quantity": 0, "amount": 0, "goods": true } ] } ] },
  "traps": ["..."],
  "declarationNeeded": true,
  "notifications": [ { "file": "expected-declaration-brasov.xml", "deliver_to": "brasov",
      "lines": [ { "cn_code": "94054239", "quantity": 0, "net_kg": 0, "gross_kg": 0, "value_lei": 0, "unit": "XPP" } ] } ] }
```
- Fictional supplier "Lumière Festive SAS", Avignon, VAT `FR00123456789`; buyer "DEMO ILUMINAT FESTIV SRL" printed as `RO90000650XX`; deliveries Brașov (county 8) and Sibiu (county 32); carrier TRANSCLUJ DEMO LOGISTIC SRL, plates `CJ00TST` / `CJ01TST`; PTF 37 Nădlac 2 - A1; invoice date 2026-12-02, transport 2026-12-04.
- Traps kept: NC via letter legend, "X" lines, a zero-value service line, French number format, weight only as "Poids total" per invoice, no CMR, two postal codes for the same Brașov address, unit XPP, net = gross.
- [ ] Step 1: write the two HTML files, email, expected.json, two XMLs.

### Task 2: Cases 02–06

**Files:** `docs/etransport/test-cases/0N-<name>/` with `source/*.html`, `email.txt`, `expected.json`, XML where a UIT is expected.
- 02 `de-invoice-cmr`: German invoice (2 NC: bearings 84821010, screws 73181595, net kg per line) + CMR (gross, trailer), delivery Oradea (Bihor 5), PTF 38.
- 03 `pl-pln-invoice`: Polish/English invoice in **PLN**, 2 NC, delivery Târgu Mureș (26), PTF 37.
- 04 `hu-invoice`: Hungarian invoice in EUR, furniture 94036010, delivery Arad (2), PTF 37.
- 05 `it-below-threshold`: Italian invoice, 120 kg, €900 → `declarationNeeded: false`, no XML.
- 06 `nl-total-mismatch`: English invoice from a Dutch supplier, lines sum 2,450.00 but printed total 2,540.00 → `expected_error`, no XML.
- [ ] Step 1: write each case's files.

### Task 3: Render

**Files:** Create `docs/etransport/test-cases/render.ps1`.
- For every `source/*.html`: Edge `--headless --print-to-pdf` → `<name>.pdf` next to `source/`; `--screenshot --window-size=794,1123` → `<name>.png` (first page; multi-page files also get a PDF only for later pages).
- [ ] Step 1: write and run it. Expected: one PDF + PNG per HTML, PNG shows the TEST DATA mark (look at one per case).

### Task 4: Checks

**Files:** Create `backend/tests/testCases.test.ts`.
- `it("every test-case XML passes ANAF's XSD and Schematron")`: for each `expected-declaration*.xml`, `validateDeclaration(xml)` → `schemaErrors` and `ruleErrors` empty.
- `it("expected.json adds up")`: per case, per notification: quantity / gross kg = sum over `goods` lines of invoices with that `deliver_to`; `value_lei` = Σ round(amount × rate, 2) within 0.01; and the XML's attributes equal the notification's numbers.
- `it("cases without a declaration have no XML")`: cases 05 and 06.
- [ ] Step 1: write the test. Step 2: `cd backend && npm test -- testCases` → PASS (fix data, not the test, on failure). Step 3: full `npm run typecheck && npm test` → PASS.

### Task 5: Leak check and index

- [ ] Step 1: grep the new folder for every real identifier from the source case (list kept in the scratchpad, never in the repo) → no hits.
- [ ] Step 2: add `test-cases/` rows to `docs/etransport/README.md` (label DERIVED for 01, DEMO for 02–06) and tick "Real foreign invoices" partially in its missing table.
