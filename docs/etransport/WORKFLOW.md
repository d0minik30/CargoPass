# e-Transport workflow: domain knowledge for AI agents

Read this before you work on anything that touches shipments, document reading, the ANAF XML,
or the driver flow. It explains **how the real-world process runs end to end**, so your code
matches what people actually do. Rules and legal detail: `docs/PROJECT.md` §4. Data model and
XML mapping: `docs/PROJECT.md` §2.5. Code lists: `docs/etransport/reference-data/`. A
Hungarian version for the team: `docs/etransport/WORKFLOW.hu.md`.

Source: one real case from 25 Nov 2026, collected by our teammate Robi: two supplier invoice
PDFs, the two resulting ANAF notifications, the request e-mail, a screenshot of the ANAF web
form, and the accountant's Excel workbook. People and companies are named by **role only**.
Never put real names, e-mails or bank details from that material into the docs or the demo.
**Exception (team decision, 2026-12-05):** the four invoices (split one per file) and the request
e-mail are in `backend/eval/extract/real/` as accuracy-test samples, until the demo. The repo is
public: deleting them later does not remove them from the git history.
Trust label for everything below: **SECONDARY (one real case)** unless marked otherwise.

---

## 1. The process in one paragraph

Goods move by road into, out of, or (for high-risk goods) inside Romania. Before the truck
leaves, **the owner of the goods** must file a declaration (a *notificare*) with ANAF's RO
e-Transport system. ANAF returns a **UIT** code. The truck may only move with a valid UIT, and
the carrier must report GPS for the whole trip. Missing or wrong data costs 20,000-100,000 lei per
offence, and repeat offences escalate to confiscation of the goods' value.

## 2. Actors

| Role | In the real case | Responsibility |
|---|---|---|
| Foreign seller | French Christmas-lighting maker (Apt, FR) | issues the invoice; goods are sold EX WORKS, so the buyer arranges transport |
| **Declarant** | the maker's Romanian subsidiary (Cluj county) | Romanian owner of the goods in an intra-EU purchase, **legally obliged to declare** |
| Representative | external accountant with the ANAF role *Declarant transporturi* | actually fills in the form on the declarant's behalf |
| Consignees | an electrical contractor in Craiova; Târgoviște city hall | where the goods are unloaded |
| Carrier | a Cluj trucking company | drives; receives the UIT; is **not** the declarant |
| ANAF | Romanian tax authority | validates, issues the UIT, tracks validity |

Key rule: **the carrier does not declare.** Who declares depends on the operation type
(`docs/PROJECT.md` §4 "Who declares"). In practice the declarant often delegates to an
accountant or forwarder. Our primary user is that person.

## 3. Pipeline, stage by stage

Each stage lists its input, its output, and the work done in between.

### Stage 1: Order and invoice (seller side)
- Output: one or more invoice PDFs. Here: 4 invoices from the same seller, same day, French
  layout with English item text.
- Each invoice can carry a delivery address that differs from the buyer's address.

### Stage 2: Transport booking (declarant side)
- Output: carrier name + CUI, tractor plate + trailer plate, border crossing of entry, planned
  date.
- Arrives as **free text in an e-mail** to the accountant ("I need a UIT code", then the carrier,
  `RO` VAT code, `CJ 12 ABC / CJ 34 ABC` (anonymised), `BORS 2`, date).

### Stage 3: Extraction (accountant; **the stage our app automates**)
Input: invoice PDFs. Output: one table of goods lines. Real rules observed:

1. **Skip non-goods pages and lines.** Page 2 of each invoice is general terms. Lines marked `X`
   (`PORT` = transport, `REGL90` = payment terms, bank details) are not goods.
2. **NC code via a legend.** The line holds only a letter key (`A`). A footer legend maps it:
   `A -> 94 05 42 39 90`. Other keys of this seller (from Robi's tooling): `A1 -> 9405310000`,
   `C2 -> 8504408390`, `D2 -> 8544429090`. The legend can differ per invoice. Never guess the
   code from the description when a legend exists.
3. **Number format.** French/Polish style: `1 104,32` means 1104.32 (strip spaces, comma to dot).
4. **Weight is per invoice, not per line.** The invoice gives `Poids total : 640,00 Kg` in a
   free-text packing note (`Colisage BL N°...`). No net weight is given.
5. **Buyer VAT code is dirty.** Printed `RO<CUI>XX`; the real CUI is the digits only. Validate
   with the CUI check digit (`docs/PROJECT.md` §5).
6. **Completeness check:** the sum of line totals must equal the invoice total in EUR.

### Stage 4: Transformation (accountant)
1. **EUR to RON.** ANAF wants `valoareLeiFaraTva` (RON, excluding VAT). Use the BNR EUR/RON
   rate. The real case used 5.3428. Which date's rate applies is an **open question** (§7).
2. **Allocate gross weight to lines** proportionally to line value within each invoice.
   **Net weight = gross weight** when the invoice gives no net figure (this is what the
   accountant did and ANAF accepted).
3. **Split by unloading place.** One notification has exactly one `locFinalTraseuRutier`. One
   truck with two drop-offs means **two notifications and two UITs**, same vehicle, same
   carrier, same start point.
4. **Aggregate by NC code within each notification.** Lines with the same NC code (and same
   unit) become one `bunuriTransportate` row: quantities, weights and RON values summed. Mixed
   units under one NC code stay separate rows. In the real case 12 invoice lines became 2 rows
   (one per notification).
5. **NC code length:** the invoice has 10 digits; ANAF accepts 4/6/8 digits. The accountant
   sent 8 (`9405.42.39`, i.e. `codTarifar="94054239"`).
6. **Goods name:** short, generic, Romanian, uppercase without diacritics, e.g.
   `DECORATIUNI LUMINOASE LED CRACIUN`. It is not the supplier's product name.
7. **Reconciliation checks, all must be 0:** lines vs invoice totals (EUR); allocated vs
   invoice gross weight; sum of notification rows vs all lines (quantity, kg, RON); number of
   rows vs distinct (NC × destination) pairs.

### Stage 5: Filing (accountant, by hand today)
The ANAF web form (`app.anaf.ro/RO-eTransport`) has four blocks. Mapping to our XML:

| Form block | Real value | XML |
|---|---|---|
| Operation type | AIC - intra-EU acquisition | `notificare/@codTipOperatiune="10"` |
| Partner | French seller, its `FR...` VAT code | `partenerComercial codTara="FR" cod=... denumire=...` |
| Carrier | Romanian company + CUI | `dateTransport codTaraOrgTransport="RO" codOrgTransport=... denumireOrgTransport=...` |
| Vehicle | `CJ12ABC` / `CJ34ABC` (no spaces; anonymised) | `dateTransport nrVehicul="CJ12ABC" nrRemorca1="CJ34ABC"` |
| Transport date | 25.11.2026 | `dateTransport dataTransport="2026-11-25"` |
| Start | `PTF Borș 2 - A3` | `locStartTraseuRutier codPtf="38"` |
| End | consignee street address | `locFinalTraseuRutier/locatie codJudet=... denumireLocalitate=... denumireStrada=... numar=...` |
| Goods | 1 row: purpose *Comercializare*, `9405.42.39`, 48 pcs, 676 kg net and gross, 45,375.16 lei | `bunuriTransportate codScopOperatiune="101" ...` |
| Documents | the two invoices (number + date) | `documenteTransport tipDocument="20" numarDocument=... dataDocument=...` |

Then *Salvare finală și generare UIT* (final save and generate UIT). In the real case each
notification was filed **through the web interface**, three minutes apart.

**Border-crossing trap:** the e-mail says `BORS 2`. ANAF has both `Borș` (code 2) and
`Borș 2 - A3` (code 38) in `border-crossings.json`. Map free text to the code list and ask the
user when it is ambiguous; never pick by fuzzy match alone.

### Stage 6: UIT and hand-off
- ANAF output per notification: UIT (shown formatted `6A1C-2J4C-9707-6297`; 16 characters
  without dashes), status *În derulare* (in progress), expiry date.
- Validity: transport date 25.11 → expires 10.12 = **15 days** (intra-EU acquisition).
- Today the UIT goes back by e-mail to the declarant, then to the carrier, then to the driver
  (often WhatsApp). Our app delivers it straight to the driver app with a QR code and countdown.

### Stage 7: After the trip
- The declarant confirms receipt (`confirmare`: 10 confirmed, 20 partially confirmed, 30
  rejected). In the real case the PDFs show *Nu există confirmări* (no confirmations yet); no
  answer counts as confirmed.
- After departure only the vehicle can change (`modifVehicul`). A trip that outlives the UIT
  must be rejected and declared again.

## 4. Real case, numbers (use as test fixture values)

| | Craiova | Târgoviște | Total |
|---|---|---|---|
| Invoices | 26118460, 26118459 | 26118448, 26118447 | 4 |
| Invoice lines | 8 | 4 | 12 |
| Quantity (pcs) | 48 | 5 | 53 |
| Gross = net weight | 676 kg | 180 kg | 856 kg |
| Value | 8,492.77 EUR | 6,391.62 EUR | 14,884.39 EUR |
| Value at 5.3428 | 45,375.16 lei | 34,149.14 lei | 79,524.30 lei |
| ANAF goods rows | 1 | 1 | 2 |
| UIT | 6A1C-2J4C-9707-6297 | 2V2T-2V4K-9707-6252 | 2 |

Measured once: request e-mail at 18:00, notifications filed at 18:36 and 18:39, so **about
35-40 minutes for two UITs**, even with an AI helper making the spreadsheet. One case only: never
present it as an average.

## 5. Data-quality problems to detect (seen in this case)

| Problem | Example | What the app should do |
|---|---|---|
| Suffix on VAT code | `RO<CUI>XX` | strip to digits, validate the check digit, show as a fix |
| Same street, two postcodes | `1100` vs `200111` Craiova | warn; let the user pick |
| Invoice route ≠ real destination | invoice says `APT --) SUATU`, goods go to Craiova | trust the delivery address, warn |
| Odd order reference | order `55-2025` dated 2026 | informational warning only |
| Free-text border name | `BORS 2` | map to code list; ask if ambiguous |
| Transport date mismatch | e-mail asks UIT for 27.11, declared 25.11 | ask the user; never invent a date |
| Missing net weight | only `Poids total` | net = gross, flagged as assumed |
| One truck, many drop-offs | 2 addresses | propose one notification per address |

## 6. What this means for our code

- The extraction schema must support **several invoices per shipment** and a **delivery address
  per invoice** (phase 2; phase 1 is one invoice, see §7). Grouping into notifications happens **after** extraction, keyed by delivery
  address.
- NC codes can come from a **legend lookup**, so the extractor must read invoice footers.
- RON conversion and weight allocation are **deterministic code**, not AI. The AI only reads the
  documents; validators and aggregators are plain functions with tests.
- Every assumption (net = gross, chosen rate date, mapped border code) must be visible to the
  operator on the Review screen, never silent.
- The demo uses fictitious companies (`docs/etransport/demo-shipment/`). This real case is for
  understanding and for test values; anonymise it before using it as a fixture.

## 7. What our app does today (phase 1: one invoice per shipment)

Decided 2026-12-05 (Dominik): first make **one invoice → one shipment → one notification → one
UIT** work end to end, then add the rest. Built in `5d88e80`; PDF, the request e-mail, the
trailer, the border from text and the Romanian name added in the extractor finish (2026-12-05).

| Stage | Phase 1 (built) | Later |
|---|---|---|
| Inputs | Photos (JPEG/PNG/WebP) **or PDFs** of **one** invoice, any number of pages, plus CMR / aviz. A PDF is read by its **text layer** (exact, no photo); a scanned PDF has none → warning "upload a photo". A photo with **another invoice number** is not used: warning "start another shipment for it" | Several invoices per shipment; OCR of scanned PDFs |
| Stage 2 request e-mail | The operator pastes the buyer's transport e-mail; the model reads carrier, CUI, truck and **trailer** plates, loading date, border crossing. Order: **CMR > e-mail > invoice** (a plate the driver or operator set beats the e-mail and the invoice). E-mail vs CMR truck or date differ → warning | Read the inbox directly |
| 3.1 Non-goods lines | The model leaves out PORT / freight, payment terms, discounts, bank details, terms pages (prompt) | n/a |
| 3.2 NC legend | The model copies the key on the line (`A`) and the footer legend; **code** looks it up. A key with no legend entry → empty + warning, never guessed | n/a |
| 3.3 Numbers | `1 104,32` and `1.240,50` read as 1104.32 / 1240.5 (prompt) | n/a |
| 3.4 Weight | Per-line weights when printed; else the gross total (invoice, or the CMR's box 11) goes to the row **when there is one row**; with several rows, what is left of the total is **shared out by net weight**, to the cent, with a warning to check it against the CMR (team rule, 2026-12-06). A row without a net weight → the operator enters the gross weights. No net weight → **net = gross, warning** | |
| 3.6 Completeness | Lines vs invoice total (`totalValue`, converted at the same BNR rate) → warning | n/a |
| 4.1 EUR → RON | BNR rate of the invoice date (`curs.bnr.ro`) | Rate date is open question 1 |
| 4.3 Split by address | No: one delivery address per shipment | One notification per address |
| 4.4 Group by NC | Yes: same NC code + unit + currency → one row (sums); ok note "12 lines grouped into 1 row" | n/a |
| 4.5 NC length | 10 digits cut to 8, ok note | n/a |
| 4.6 Goods name | **Code**, not the model: the NC code's generic Romanian name (`ncNames.ts`, longest prefix 8/6/4 digits) + the sizes and standards printed on the line (`6205-2RS`, `DIN 933`, `1,0 MM`), those shared by every line of a grouped row; capitals, no diacritics; ok note "check them". Code not in the table → the invoice's text + warning to write the name | Table covers ~150 common headings only |
| Trailer plate | `transport.trailerPlate` → `nrRemorca1`; same format check as the truck | Second trailer (`nrRemorca2`) |
| Border from free text | Code maps the written name to ANAF's list: `Borș 2 (A3)` → 38. A name that starts another one (`Borș` = 2 or 38, `Nădlac` = 4 or 37, `Turnu` = 21 or 7) or names two crossings → warning, the operator picks. A crossing the operator picked is kept (warning if the papers differ) | n/a |

Code: `backend/src/modules/shipments/invoiceGoods.ts` (lines → rows), `extraction.ts` (which
invoice, merge with the CMR and the e-mail), `borderCrossing.ts` (name → code), `pdfText.ts`
(PDF text), `ai/tasks/shipmentExtract.ts` (the prompt). Every assumption is a check on the Review
screen. Tests: `backend/tests/invoiceGoods.test.ts`, `extractInputs.test.ts`.

**How well does it read?** `cd backend && npm run ai:accuracy` runs the configured model on the
samples in `backend/eval/extract/` (demo invoice and CMR photos, a fictitious French PDF invoice
with NC keys, a fictitious transport e-mail) and prints **right / empty / wrong** per field.
"Empty" is safe (the operator fills it); "wrong" is what to fix. Add a sample = a file plus its
answers in `cases.json`.

## 8. Open questions (do not resolve by guessing)

1. **Rate date:** Robi's sheet says "usually the previous day's BNR rate"; our demo uses the
   invoice date. Unconfirmed which one ANAF expects.
2. **Unit code:** the spreadsheet says `Bucăți (H87)`, but the filed notifications show
   `Bucăți (XPP)`. Unknown which the accountant picked and why.
3. **Date mismatch:** the e-mail requested a UIT for 27.11; the declarations say 25.11.
4. **Volume and willingness to pay:** how many UITs per week, and would they pay. Ask Robi's
   contact.
