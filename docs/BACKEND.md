# Backend: how the pipeline works, what is built, what is left

Dominik's living checklist for the backend. Read this to understand the pipeline end to end.
Updated in the same push as every backend phase: tick `[x]` with the commit when done.
Route details and status codes: `backend/README.md`. Shortcuts and gaps: `docs/GAPS.md`.

## 1. The pipeline in one picture

```
 operator (web, Dávid)                          backend                                  ANAF
 ─────────────────────                          ───────                                  ────
 New shipment ───────────────▶ POST /shipments                 → draft
 Photo / PDF of invoice, CMR ▶ POST /shipments/:id/documents   → file stored (SQLite BLOB)
 Paste the transport e-mail ─▶ POST /shipments/:id/request     → text stored on the shipment
 "Read documents" ───────────▶ POST /shipments/:id/extract     → AI reads each photo, each PDF's
                                                                 text and the e-mail,
                                                                 EUR/HUF... → lei (BNR rate),
                                                                 CMR > e-mail > invoice merged,
                                                                 border name → ANAF code,
                                                                 all checks run → needs_review
 Fix fields by hand ─────────▶ PATCH /shipments/:id            → checks run again (incl. live
                                                                 ANAF lookup of the carrier CUI,
                                                                 "declaration needed?")
 Pick driver ────────────────▶ PATCH /shipments/:id {driverId}
 Approve ────────────────────▶ POST /shipments/:id/approve     → ready (no errors, driver assigned)
 (optional) see the XML ─────▶ GET  /shipments/:id/xml         → XML + ANAF XSD/rules result
 Send to ANAF ───────────────▶ POST /shipments/:id/submit      → submitted ──upload XML──▶ simulator
                                                                 waits for the verdict ◀── UIT
                                                               → declared (UIT, 15 days)
 driver (Android, Aron)
 ──────────────────────
 Log in with the office's code ▶ POST /drivers/login {code} → {driver, token}; every route below
                                 sends that token (401 none, 403 another driver)
 Send papers at loading ─────▶ POST /drivers/:driverId/shipments {plate} → draft (fromDriver)
   + invoice / CMR photos ───▶ POST /drivers/:driverId/trips/:tripId/documents → office: Read documents
 See trips + UIT ────────────▶ GET  /drivers/:driverId/trips   (no prices, no supplier; own papers too)
 Photo of CMR on the road ───▶ POST /drivers/:driverId/trips/:tripId/documents → on the shipment
 "TRUCK CHANGED" ────────────▶ POST /drivers/:driverId/trips/:tripId/truck-change → truckChange
 "Delivered" ────────────────▶ POST /drivers/:driverId/trips/:tripId/delivered → delivered

 operator again
 Approve truck change ───────▶ POST /shipments/:id/vehicle     ──modifVehicul XML─▶ simulator
                                                               → new plate, same UIT
 Refuse truck change ────────▶ DELETE /shipments/:id/truck-change
 Confirm goods ──────────────▶ POST /shipments/:id/confirm     ──confirmare XML──▶ simulator
                                 full | partial | rejected     → closed
```

Statuses: `draft → needs_review → ready → submitted → declared → delivered → closed`.
Every change adds an audit line (who, when, what) to the shipment.

## 2. Where each step lives (`backend/src`)

| Step | File | What it does |
|---|---|---|
| Routes | `modules/shipments/shipments.routes.ts` | guard (office account; login only with `OFFICE_LOGIN=on`) → zod validation → service |
| Create, edit, photos, approve, XML | `modules/shipments/shipments.service.ts` | status rules, audit lines |
| Reading contract + merge | `modules/shipments/extraction.ts` | what the AI must return per paper / e-mail; phase 1 = one invoice (its pages; another invoice number → warning); invoice wins supplier/goods; CMR > e-mail > invoice for transport/address; demo values |
| Border name → code | `modules/shipments/borderCrossing.ts` | "Borș 2 (A3)" → 38; a name that fits several crossings → the operator picks |
| PDF text | `modules/shipments/pdfText.ts` | checks an upload is a PDF; reads its text layer (first 10 pages, 20,000 characters), one line per printed line, ` | ` between columns |
| Invoice lines → ANAF rows | `modules/shipments/invoiceGoods.ts` | NC legend lookup, 10 → 8 digits, group by NC code, total weight, net = gross flagged, lines vs invoice total (`WORKFLOW.md` §7) |
| Read documents | `modules/shipments/extract.ts` | runs AI task `shipment-extract` (or demo values) on every photo, PDF text and the e-mail, then checks |
| Reading accuracy | `eval/extract/` | `npm run ai:accuracy`: the configured model on samples with known answers, right / empty / wrong per field; real papers in the gitignored `local/` (`-- --local`) |
| All checks, one call | `modules/shipments/runChecks.ts` | field checks + live ANAF lookup of the carrier's CUI + "declaration needed?"; used by edit, read, approve, submit |
| Field checks | `modules/shipments/shipments.checks.ts` | every required field, CUI check digit, border crossing side: error / warning / ok |
| Declaration needed? | `modules/shipments/declarationRule.ts` | over 500 kg OR over 10,000 lei → needed, with the reason; names high-risk goods |
| Company register | `modules/companies/` | CUI check digit (`cui.ts`); ANAF public register lookup, cached a day (`companyLookup.ts`, `COMPANY_LOOKUP=anaf\|off`) |
| ANAF XML | `modules/shipments/declaration.ts` | builds the e-Transport v2 XML (op 10 = intra-EU purchase) and the `confirmare` XML |
| Send to ANAF | `modules/shipments/submit.ts` | upload → poll status → store UIT; ANAF refusal → back to review |
| Confirm delivery | `modules/shipments/confirm.ts` | `confirmare` for the UIT → closed |
| Truck change | `modules/shipments/vehicle.ts` | driver's request → `modifVehicul` for the UIT → new plate; or refuse |
| Exchange rates | `modules/rates/` | BNR reference rates (`EXCHANGE_RATES=bnr\|off`), `GET /exchange-rates/:currency` |
| Driver routes | `modules/drivers/`, `middleware/driverGuard.ts` | login with the office's code, trip list without prices, Delivered tap, photos from the road, truck change |
| Company | `GET /company` in `modules/shipments/shipments.routes.ts` | our name + CUI as declared (`declaration.ts` constants), for the office header |
| Driver codes | `security/driverCodes.ts` | 8 characters (`K7QM-4TXP`), stored only as an HMAC with `DATA_KEY`; `POST /drivers` answers it once, `POST /drivers/:driverId/code` renews it (old phone logged out) |
| ANAF simulator | `modules/anaf/` (Krisztian) | validates with ANAF's real XSD + Schematron, gives UITs |
| AI task | `modules/ai/tasks/shipmentExtract.ts` | one photo or text → `DocumentReading` (prompt, strict JSON schema, mock = demo values); Roby tunes it |
| Follow-up messages | `modules/shipments/anafMessage.ts` | `confirmare` / `modifVehicul` sent once; a retry while ANAF is busy only polls |
| Database | `db/schema.ts`, `db/*.repo.ts` | SQLite: users, drivers, shipments (JSON), document_images, anaf_uploads |
| Demo data | `db/demoShipments.ts` | 8 shipments incl. `s-demo` with planted mistakes + photos; on every start their dates move to today |

## 2a. Where each value comes from

Papers come from the buyer, the supplier, the carrier, the office, or the driver (at loading or
on the road): `documents[].source`. Each field records the paper or person that set it last:
`fieldSources` (`modules/shipments/sources.ts`, `9c381c1`). `from: "request"` = read from the
buyer's transport e-mail.

| Field | Where it comes from | Recorded as |
|---|---|---|
| Supplier (name, country, VAT) | invoice (else CMR box 1); operator edit | `fieldSources.partner` |
| Goods rows: NC, quantity, unit, **weight**, value | invoice lines + legend + invoice total weight (else a CMR / aviz with goods); value → lei at BNR; operator edit | `fieldSources.goods` |
| **Truck plate** | CMR box 25; the driver at "Send papers"; the transport e-mail, then the invoice, only when nothing else; operator edit; a truck change (driver reports, office sends) | `fieldSources["transport.plate"]` |
| Trailer plate | CMR, else the transport e-mail, else the invoice; operator edit → `nrRemorca1` | `fieldSources["transport.trailerPlate"]` |
| Carrier (name, country, CUI) | CMR, else the transport e-mail, else the invoice; operator edit; CUI checked live at ANAF | `fieldSources["transport.carrier"]` |
| Transport date | CMR, else the transport e-mail, else the invoice; operator edit | `fieldSources["transport.date"]` |
| Delivery address | CMR box 3, else the e-mail, else the invoice's delivery address; operator edit | `fieldSources["route.endAddress"]` |
| Border crossing | the name written in the e-mail (else CMR, invoice) mapped to ANAF's list when clear; else the operator picks; a pick is never overwritten | `fieldSources["route.borderCrossing"]` |
| **Driver** | operator assigns; or the driver who sent the papers | `fieldSources.driverId`; the name from `GET /drivers` |
| UIT, start date, validity | ANAF (simulator) on submit | `uit`, `uitStartDate`, `uitValidityDays` |

## 2b. What we check, and against what (for the pitch)

Every shipment passes **four layers of checks**. The first two run while the operator is still
on the Review screen, in English, on the exact field; ANAF itself only answers after sending,
in Romanian, with "ok" or "nok" and a list of rule codes. Why it matters: a wrong or missing
declaration costs **20,000-100,000 lei per offence**, the driver 5,000-10,000 lei, and repeat
offences confiscate 15% → 50% → 100% of the goods' value (`PROJECT.md` §4).

### Layer 1: our own checks (no internet, instant, on every edit)

| What | Rule | Level | Why it matters |
|---|---|---|---|
| Is a declaration needed? | over 500 kg gross **or** over 10,000 lei → needed, with the reason; below both → "No UIT needed": sending to ANAF is refused, the driver gets the trip with the reason and delivers it without a UIT | answer | The operator does not have to know the law; below both, no declaration (no wasted UIT) |
| High-risk goods | NC heading on the OPANAF 802/2022 list (vegetables, fruit, drinks, sand/gravel, clothing, footwear, steel bars) | named in the reason | These are what ANAF inspects hardest |
| Supplier | name and country present; country must be another EU state (op 10 = intra-EU purchase) | error | Wrong operation type = wrong declaration |
| Goods lines | description, NC code (4/6/8 digits), quantity > 0, known unit (UN/ECE), net > 0, gross > 0, **gross ≥ net**, value in lei | error | Each one is an ANAF refusal (BR-020, BR-028, BR-034 ...) |
| Truck plate | no spaces, capitals and digits only (`HU ABC 123` ✗ → `HUABC123`) | error | ANAF BR-031; the most common paper-to-form mistake |
| Carrier | name and country; a Romanian carrier needs its CUI, with a valid **check digit** | error | ANAF BR-043; a typo is caught before sending |
| Border crossing | must be one of ANAF's 38 codes; **side vs supplier country** (goods from DE via Calafat? from outside the EU?) | error / warning | A crossing that does not match the route is a red flag at a road check |
| Delivery address | "Street, Town"; town must resolve to a county | error | ANAF needs the county code |
| Documents | at least one invoice or CMR | error | The declaration lists the documents |
| **Invoice vs CMR** (from the photos) | gross weight on the invoice vs on the CMR (more than 1% apart) | warning | Two papers for one load that disagree = a wrong quantity fine |
| **Sums** (from the photos) | the document's lines add up to the total weight written on it, and to the **invoice total** (value) | warning | Catches a misread line or a missing line |
| **NC from the legend** (from the photos) | a key on the line (`A`) is looked up in the invoice's footer legend; unknown key → empty, never guessed; 10 digits → 8 | ok note / warning | Real French invoices print only a key (`WORKFLOW.md`) |
| **Rows** (from the photos) | lines with the same NC code + unit grouped into one ANAF row; only a total weight → it goes to the one row; no net weight → net = gross | ok note / warning | How the accountant files it; every assumption is visible |
| **One invoice per shipment** (phase 1) | photos with another invoice number are not used | warning | Start another shipment for it |
| Currency | EUR, HUF... converted to lei at **BNR's rate** of the invoice date (weekend → Friday's) | ok note | ANAF wants lei; nobody looks up a rate by hand |
| Currency, BNR silent | the value stays empty | warning | The operator enters it (the app can ask `GET /exchange-rates`) |
| **Invoice vs CMR truck** (from the photos) | the plate on both papers (spaces ignored) | warning | The declared truck must be the one on the CMR |

### Layer 2: ANAF's public company register (live, internet)

`POST webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva` (public, no certificate), for a Romanian
carrier's CUI. Answers kept a day.

| ANAF says | We show |
|---|---|
| CUI not in the register | accepted, no note (shortcut: our test papers use made-up CUIs; ANAF answers these with 404) |
| company inactive or deregistered | **error**: "<name> is inactive or deregistered at ANAF" |
| company exists, other name than on the CMR | warning: "ANAF has this CUI as <name>" |
| company exists, same name | ok: "Registered at ANAF: <name>" |
| ANAF does not answer | no note (shortcut: the warning told the operator nothing useful) |

Pitch line: *"We check the carrier against ANAF's own register before you declare: a fake or
dissolved carrier is caught on the Review screen, not at the border."*

### Layer 3: ANAF's official rules, run by us before sending

`GET /shipments/:id/xml` (the Declaration screen) runs the XML through **ANAF's own files**
(`docs/etransport/anaf-reference/`): the **XSD v2** (structure, types, code lists) and the
**Schematron v2.0.2** (66 business rules); the simulator runs the same files on every upload.
Groups of rules:
- Message type: one of notification / correction / confirmation / deletion / vehicle change.
- Declarant: CUI format valid in Romania (BR-002).
- Operation type vs partner: e.g. intra-EU purchase needs an EU partner (BR-004..BR-007).
- Goods: gross ≥ net (BR-020), positive weights, no negative quantity or value, max 2 decimals,
  NC code 4/6/8 digits (BR-020, BR-027..BR-042).
- Transport: plate and trailer plates 2-20 capitals/digits (BR-031..BR-033), Romanian carrier
  CUI valid (BR-043).
- Route: start and end each exactly one of border crossing / customs office / address
  (BR-210, BR-211), town and street 2-100 characters.
- Code lists: country (ISO, Greece = EL), county, unit, operation type, purpose, border crossing,
  customs office, confirmation type, document type (BR-CL-001..010).
- UIT: format and check digit (BR-003, BR-019).

Pitch line: *"Before it leaves the office, the XML is checked with ANAF's own schema and all 66
business rules: the operator sees a refusal before ANAF does."*

### Layer 4: ANAF e-Transport itself (simulated today)

Messages we send: `notificare` (the declaration), `modifVehicul` (truck changed on the road,
same UIT) and `confirmare` (delivery). Krisztian's simulator (`modules/anaf`) has the real API's shape: upload XML →
`index_incarcare` → poll `stareMesaj` → `ok` + **UIT** (official format, valid check digit) or
`nok` + the rule codes. A refusal puts the shipment back in review with ANAF's messages on it.
After delivery we send the **`confirmare`** (full / partial / rejected) for the UIT, which
intra-EU purchases need. Switching to real ANAF = a qualified certificate + OAuth (`later`).

### What ANAF cannot do, and we do

- ANAF never sees the paper: only we compare the invoice, the CMR and the form.
- ANAF does not say whether you need to declare at all: we do, with the reason.
- ANAF answers after you send, in Romanian, per rule code: we answer while you type, in plain
  English, on the field.
- ANAF does not tell the driver: the UIT goes straight to the driver's app.

## 3. Built

- [x] Shipments table (8 demo shipments until `dc95833`, now test data only): `21fef56`
- [x] Routes: list, read, create, edit, documents, approve: `a6f3f27`
- [x] Removed template leftovers (items, agent): `30ba6d3`
- [x] ANAF XML + check of every declaration field: `6e4ade4`
- [x] Send to ANAF and store the UIT: `a6b982b` (fake-clock test `7a118a6`)
- [x] Driver routes, no login: `21f206a`, `4d999d3`
- [x] Document photos stored and served: `c6e34bc`
- [x] Draft → review when fields are written: `82ad525`
- [x] Demo photos for `s-demo`: `2fcc2b0`
- [x] Delivery confirmation to ANAF → closed: `04d7725`, `e43157a`
- [x] Document reading `/extract` (demo values until Roby's task): `a43f61c`, `b38ec25`
- [x] "Is a declaration needed?" rule (500 kg / 10,000 lei, high-risk goods named): `4c2a6bd`
- [x] Validators: CUI check digit `8dd678e`, live ANAF company lookup `f6b0622`, border crossing
      vs supplier country `ccd89f2`, lines vs document total `6afb6a8`
- [x] Approve needs a driver (409 `NO_DRIVER`): `ee696e3`
- [x] Demo dates follow the server start (countdowns read the same on demo day): `58e9307`
- [x] Submit refuses a shipment whose driver was removed: `7eb136c`
- [x] Driver photos from the road (CMR / aviz) on the shipment, not in the XML: `644e89e`
- [x] Truck change: driver reports, operator sends `modifVehicul` or refuses: `0a539fd`
- [x] BNR exchange rate: EUR/HUF... → lei at the document date's rate; `GET /exchange-rates`: `0f84694`
- [x] Invoice vs CMR truck plate warning: `0380725`
- [x] "Today" is Romania's date, not UTC (UIT start after midnight): `bfd3bda`
- [x] AI task `shipment-extract` (real model reads the photos; mock = demo values): `a7a1099`
- [x] Confirmation / vehicle change sent to ANAF once, even on retry: `9fed65f`
- [x] Driver papers: driver starts a draft with their truck, sends invoice / CMR / aviz; the office
      reads and declares them; the CMR's plate wins with a warning: `cd82ad7`
- [x] Extract phase 1 (real invoices, one per shipment): NC legend, grouping by NC code, total
      weight + net = gross flagged, lines vs invoice total, prompt for real layouts: `5d88e80`
- [x] No UIT needed (below 500 kg and 10,000 lei): never sent to ANAF (409 `NOT_NEEDED`), the
      approved trip goes to the driver, Delivered and confirm work without a UIT: `b7b954e`
- [x] Where papers and fields come from (document source + who/when, field sources): `9c381c1`
- [x] Extractor finished: PDF invoices (text layer), the transport e-mail (carrier, truck + trailer,
      date, border), trailer plate in the XML, border name → ANAF code (ambiguous → ask), generic
      Romanian goods names, accuracy harness `npm run ai:accuracy`: `0cec0b1`
- [x] Fixes from Roby's accuracy run: PDF columns, copied legend entry, `unitPrice` check, no currency
      ≠ lei, conversions as warnings, supplier country from the VAT prefix: `ae1c76b`
- [x] Fixes from the Qwen run on the real case: buyer field, VAT format check, terms pages not sent,
      weight from the PDF text: `e285c17`
- [x] Code fills empty fields from the text: weight (12 languages), supplier VAT, e-mail plates,
      carrier, date: `7dd3961`, `72910dc`
- [x] No mock data: no demo shipments / drivers seeded (old ones removed on start), no `AI_PROVIDER=mock`,
      `POST /drivers` + `seed -- --driver`: `dc95833`
- [x] Delivered refused while a truck change waits for the office (409 `TRUCK_CHANGE_PENDING`): `0fd4c79`
- [x] Remove one wrong page (draft / in review) with its stored file: `b35796e`
- [x] Same page added twice is read once, with a warning (exact copies): `edd96ed`
- [x] Drivers log in with a personal code from the office; the phone never lists names; driver routes take only
      that driver's token: `61f3b9c`, `4c9c4c7`, `38601fd`
- [x] Team tracking files (PROGRESS, HANDOFFS, GAPS): `7ce77f9`, `a11fb76`, `d66cf64`

## 4. Left

Backend MUST and SHOULD: **all built**. Checked live from a laptop (this container cannot reach
ANAF or BNR), 2026-12-05:
- [x] ANAF company lookup: RO14399840 → DANTE INTERNATIONAL SA, active
- [x] BNR rates: the XML moved to `curs.bnr.ro` (www.bnr.ro answers with its home page); host fixed

Not backend (SHOULD in other areas):
- [ ] Expiry push notification to the driver: Aron (Expo push); the trip already has the UIT dates
- [ ] Highlight on the photo where a field came from, Claude fallback: Roby (AI output)

Waiting on others (no backend work):
- [ ] Roby runs `npm run ai:accuracy` on the local model, tunes the prompt, logs the numbers
      (Ministral 617/636 = 97% before `72910dc`; re-run asked)

Backend, next:
- [x] A supplier read as the Romanian buyer: the one foreign VAT number and its company win: `1d7f208`

Shortcuts to revisit after the hackathon: `docs/GAPS.md`, section Dominik.
