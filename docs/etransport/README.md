# e-Transport materials

Everything the build needs about ANAF e-Transport, sorted by **how much we can trust it**.

| Label | Meaning |
|---|---|
| **OFFICIAL** | ANAF's own file, unchanged |
| **DERIVED** | extracted by script from ANAF's files; as reliable as the source |
| **SECONDARY** | from a library, guide or press article; probably right, verify when possible |
| **APPROXIMATED** | our own best guess or a placeholder |
| **DEMO** | invented for the demo; fictitious companies |

## Folders

| Path | What | Label |
|---|---|---|
| `anaf-reference/schema_ETR_v2_20230126.xsd` | XML schema v2 (structure, types, code lists with names) | OFFICIAL (added by Dávid; source URL in PROJECT.md §9) |
| `anaf-reference/eTransport-validation_v2.0.2_20240812.sch` | Business rules (Schematron, 61 checks + 5 info reports) | OFFICIAL |
| `anaf-reference/examples/` | 7 ANAF sample XMLs: `aic_01_*` = intra-EU purchase (our case), `ttn_01_*` = domestic | OFFICIAL |
| `reference-data/operation-types.json`, `border-crossings.json` (38, with neighbour country), `counties.json` (42), `customs-offices.json` (90), `countries.json` (255, with `eu` flag), `purpose-codes.json` (+ allowed codes per operation type), `document-types.json`, `confirmation-types.json` | Code lists for dropdowns and validators | DERIVED (`build_from_anaf.py` regenerates them) |
| `reference-data/business-rules.json` | All Schematron rules as JSON (id, XPath test, Romanian message), to show readable errors | DERIVED |
| `reference-data/high-risk-nc.json` | High-fiscal-risk CN headings (OPANAF 802/2022) | SECONDARY |
| `reference-data/units.json` | Common unit codes + invoice-text aliases (kg, Stk, buc, Sack…) | APPROXIMATED |
| `anaf-api/README.md` | API paths and JSON responses the simulator copies (upload, stareMesaj, lista), UIT rule | SECONDARY (field names from an open-source client; values invented) |
| `demo-shipment/invoice.png/.pdf`, `cmr.png/.pdf` | German supplier invoice + CMR with 3 planted problems | DEMO |
| `demo-shipment/source/*.html` | Editable sources of those two documents (open in a browser, print to PDF) | DEMO |
| `demo-shipment/expected.json` | Ground truth: what is on the paper, the planted problems, expected decisions | DEMO |
| `demo-shipment/expected-declaration.xml` | The XML our app should produce after the operator's fixes; passes the ANAF XSD | DEMO |
| `test-cases/01-fr-two-destinations/` | A real filed case, anonymised: 4 French invoices in 2 PDFs, 2 delivery towns → 2 UITs, no CMR; real traps kept (CN via letter legend, non-goods lines, "RO…XX" CUI). Names, ids, products, amounts and dates all changed | DERIVED |
| `test-cases/02-…` – `06-…` | Invented cases: German invoice + CMR, Polish invoice in PLN, Hungarian invoice, below the thresholds (no UIT), invoice total that doesn't add up | DEMO |
| `test-cases/*/expected.json`, `expected-declaration*.xml`, `email.txt` | Per case: what is on paper, the traps, the correct notification(s) and the client's request. Every XML passes the ANAF XSD + Schematron (`backend/tests/testCases.test.ts`). Rates are placeholders | DEMO |
| `test-cases/render.ps1` | Re-renders every `source/*.html` to PDF + PNG with headless Edge | DEMO |

Verified here: every OFFICIAL example and `expected-declaration.xml` pass the XSD (`xmllint`), and
the UIT check-digit rule matches ANAF's example UIT. The Schematron rules have **not** been run yet
(needs an XSLT 2.0 engine such as SaxonJS; see below).

## What is still missing

| Missing | Who can get it | Until then |
|---|---|---|
| Real ANAF replies (exact error texts, real `dateResponse` format) | A mentor or company with SPV access: one test upload or a screenshot | `anaf-api/README.md` shapes, rule messages from the Schematron |
| Proof ANAF accepts our XML | Same: one upload to ANAF's test environment, done on their computer | XSD + Schematron locally ("passes ANAF's official validation") |
| Real foreign invoices and CMRs (photographed, stamped, handwritten) | Mentor / a forwarder, anonymised (one real case so far: `test-cases/01-…`, PDFs, no CMR) | `demo-shipment/`, `test-cases/`; print them and photograph on a table |
| BNR exchange rate of the invoice date | The backend at runtime (`curs.bnr.ro/files/xml/years/nbrfxrates<year>.xml`, public, no key) | placeholder 4.9750 in `expected.json` |
| ANAF company lookup answers (name, VAT status) | The backend at runtime (public API, no key) | treat as warning when offline |
| Schematron run (and a compiled `.xsl` for the backend) | Any of us: SchXslt (Maven `name.dmaus.schxslt:schxslt`) + `xslt3` npm | hand-coded checks for op 10 |
| Correct CN code for line 2 (cement grout) | Mentor or a customs broker | 38245090, our guess |
| Time per declaration, pain, willingness to pay | Interview the mentor / a forwarder | secondary numbers in PROJECT.md §3 |
| Full UN/ECE unit lists | unece.org (Rec 20/21) | `units.json` subset |
| Official OPANAF 802/2022 annex | static.anaf.ro PDF | `high-risk-nc.json` summary |
