# PROJECT: e-Transport Copilot (working name)

> **For every agent (Claude, Codex) and teammate: read this first.** It is the single source
> of truth for WHAT we are building and WHY. AGENTS.md has the HOW (git, checks, conventions).
> The team chose this idea on 2026-12-04. Section 1 is the end product we pitch; section 2 is
> the slice of it we build at PoliHack. Anything not in section 2 is out of scope for code.
> Facts marked _(secondary)_ come from press or vendor pages, not from ANAF texts.

PoliHack v20, AppDev, theme "Zero-Friction Living - Smart Tools for Everyday Problems".
Theme angle: **zero friction for small business owners**, whose everyday life includes a
government portal, a deadline and a fine.

---

## 1. The end product (what we pitch)

### One line

**The invoice arrives; a local AI turns it into ANAF's e-Transport XML, plain code checks it,
the app sends it to ANAF, and the UIT code lands on the driver's phone. No retyping in SPV
or SmartBill, and the company's data never leaves its own machine.**

### The flow, A to Z

```
 Supplier invoice + CMR      Office operator (app)                ANAF e-Transport        Driver (app)
 (photo / PDF, any language)
        │  1. capture   ──▶  2. AI reads → shipment fields
        │                    3. code checks (XSD, Schematron, CUI,
        │                       thresholds) → operator fixes red fields
        │                    4. approve → e-Transport XML v2
        │                    5. send ──────────────────────────▶  UIT issued
        │                    6. UIT saved, 5/15-day countdown ◀──      │
        │                    7. assign truck + driver ─────────────────────────────────▶  UIT + QR + countdown,
        │                                                                                  "delivered" tap
        └──────────────────  8. vehicle change / delivery confirmation / close
```

Today steps 2-7 are a clerk retyping a foreign invoice into SPV or SmartBill's e-Transport
form, then sending the UIT to the driver on WhatsApp. **We replace that whole step.**

### Who it is for

| Customer | Their job today | What they get |
|---|---|---|
| **Transport and forwarding companies** (case de expediții, primary) | Receive the client's invoice, retype it into SPV or SmartBill on the client's behalf (mandate / împuternicit), then WhatsApp the UIT to the driver; dozens a day | Invoice in, UIT on the driver's phone; only doubtful fields to check |
| **Romanian SMEs that buy goods from other EU countries** | An office clerk or the accountant retypes a foreign supplier's invoice and CMR into SPV, against a 3-day window | One photo or forwarded email per shipment |
| **Accounting firms** (cabinete de contabilitate) | Declare for many clients, chase missing documents | A queue across clients |

Legally the **owner of the goods** declares (for an intra-EU purchase: the Romanian buyer);
a transport or forwarding company does it **by mandate**. The carrier's own duties are carrying
the UIT and sending GPS.

Not the target: sellers who issue their invoices in SmartBill/Oblio/Saga; those tools already
generate the seller's declaration from their own invoice. We cover **the inbound side**, where
the data arrives on someone else's paper, and we **replace** the manual SPV / SmartBill
e-Transport form for it.

### What the end product does (six pillars)

1. **Capture**: phone camera (driver or warehouse), PDF upload, forwarded supplier email.
2. **Understand**: a small multilingual vision-language model, running locally and
   fine-tuned on transport documents (CMR, invoices, delivery notes in RO/DE/IT/HU/PL...),
   turns them into one structured shipment.
3. **Validate**: deterministic code, not AI:
   - is a declaration needed at all (2.5 t vehicle; > 500 kg **or** > 10,000 lei),
   - ANAF's official XSD + Schematron business rules,
   - CUI check digit + live ANAF company lookup,
   - high-risk NC code list (OPANAF 802/2022),
   - plate format, gross ≥ net weight, sums.
   Doubtful or failing fields go to a human review queue.
4. **Declare**: sends the XML to ANAF's e-Transport API with the company's certificate,
   polls the status and stores the UIT. Batch filing for forwarders and accountants.
5. **Hand off and track**: the UIT goes straight to the assigned driver's app (code, QR,
   countdown). Validity countdown (5 or 15 days), vehicle/plate change before departure,
   delivery confirmation, quantity corrections until the 25th of next month, re-declaring
   when a trip overruns.
6. **Integrate and prove**: export the shipment to the accounting software (Saga XML
   import, SmartBill/Oblio APIs); an audit log of what the AI read, who changed what and
   who approved, ready for an ANAF inspection.

Runs **on-premise** (an office PC or small box) because shipment papers carry prices,
suppliers and customers. A bigger cloud model can be an opt-in fallback for hard documents.

### Business model (proposal, not validated)

| Tier | Price | Anchor |
|---|---|---|
| Free | up to 30 UIT/month | Procesio's free tier |
| Small | €5/month, up to 300 UIT | under SmartBill's cheapest e-Transport setup (€7.83/month) |
| Forwarders / accountants | €19/month per client company, unlimited | |

Running cost per UIT is almost zero _(our estimate)_: the model runs on the client's PC, the
ANAF API is free, and the client already has the certificate for SPV. The value is labour: at
~1 lei per clerk-minute (INS gross average 9,532 lei, Sept 2026), saving ~8 minutes per UIT
saves ~8 lei; a forwarder at 30 UIT/day saves ~5,000 lei/month _(minutes not yet measured:
time one real invoice + CMR typed into SPV vs. reviewed in our app)_. We have **no**
willingness-to-pay data yet; say so if asked.

### Roadmap (pitch slide)

| Phase | What |
|---|---|
| **PoliHack (now)** | Invoice photo → checked XML → send (ANAF simulator) → UIT → driver's phone (section 2) |
| Next | Real ANAF API filing with the company certificate, email-inbox capture, fine-tuned model, Saga export |
| Then | Multi-client mode for forwarders and accountants, GPS hand-off, on-phone model for drivers |
| Later | Other countries' adapters (Hungary EKÁER, Poland SENT) and EU **eFTI** platform (authorities must accept electronic freight data from **9 July 2027**) |

### The pitch story (3 minutes)

1. **Pain** (30 s): Ana, an operator at a Cluj forwarding company, gets a client's German invoice
   and a CMR photo. She has a 3-day window to retype it into SPV, then WhatsApp the UIT to the driver. Fines are 20,000-100,000 lei
   per mistake, with confiscation of up to 100% of the goods' value on repeat offences;
   26.2M lei of e-Transport fines in 2025 and Q1 2026 is running ~50% faster _(secondary, ANAF data)_.
2. **Gap** (20 s): SmartBill, Oblio and Saga declare what you **sell**. Nobody reads what you
   **buy**: foreign paper that arrives before anything is in the ERP.
3. **Live demo** (90 s): section 2.3, invoice to driver's phone.
4. **Why us** (20 s): local AI (Romania has the EU's lowest AI adoption, 5.2%, and only ~25% of
   firms pay for cloud); the model only reads, code decides; ANAF's own rules built in.
5. **Vision** (20 s): roadmap above; Europe moves to digital freight data by 2027.

Judge one-liners:
- *ChatGPT reads the waybill. We check it, declare it and watch the expiry, without the data leaving the machine.*
- *SmartBill declares what you sell. We declare what you buy, from the German invoice and the CMR, before it reaches your accounting software.*

---

## 2. What we build at PoliHack (the demo slice)

### 2.1 Scope

**MUST (one complete live path, ~24 h):**
1. Login with two roles: **operator** (office) and **driver**; company profile (name, CUI).
   Login and roles exist in the template.
2. Capture 1-2 photos per shipment, tagged CMR / Factură / Aviz.
3. One AI extraction task (`backend/src/modules/ai/tasks/`) → shipment JSON; fields left
   empty when unsure.
4. "Is a declaration needed?" rule with the reason shown.
5. Validators: CUI check digit, live ANAF lookup, plate format, gross ≥ net, sums,
   operation-type rules (partner country, border-crossing side), required fields.
6. Review screen: photo + fields green/amber/red, inline edit; Approve disabled while errors exist.
7. e-Transport XML v2 generation, validated against ANAF's XSD (and Schematron if time) in
   `docs/etransport/anaf-reference/`.
8. **Send to ANAF**: a built-in **ANAF simulator** with the real API's shape (upload XML →
   `index_incarcare` → `stareMesaj` → UIT in the official format with a valid check digit; a
   schema error comes back as `nok`). One adapter interface, so the real API plugs in later.
   Labelled "simulated ANAF" on screen.
9. **UIT to the driver, inside our Android app** (the AppDev core of the demo): assign truck
   plate + driver; the same app, logged in as the driver, shows their shipments with UIT,
   QR code and countdown, and a "Delivered" button. No WhatsApp, SMS or share sheet.
10. Shipment list by status with the validity countdown.
11. Audit log (AI output, edits, approval, submission, driver hand-off).

**SHOULD (only when MUST is stable):** expiry warning push notification to the driver; highlight on the photo where a field came from; Claude
fallback when the small model is unsure; vehicle change; delivery confirmation; a German or
Hungarian document in the demo; measured results on our test set.

**WON'T (pitch slide at most):** real ANAF submission (needs a qualified certificate; even the
test API needs one; the adapter is ready, the demo uses the simulator), GPS tracking (the carrier's separate duty), routing/TMS, invoicing,
e-Factura, customs procedures for non-EU borders, other countries, multi-client accounts,
on-phone model, fine-tuning unless test accuracy is poor.

### 2.1b Build decisions (Dávid's calls while writing this; change them here if wrong)

1. **Operation type: MUST supports only intra-EU acquisition (AIC, code 10)** end to end.
   The type is fixed to 10 in the MUST slice; other types (TTN 30, IMP 40...) are a pitch
   slide. The rule/XML code keeps the type as a field so more can be added later.
2. **Fields that are not on the paper** come from the **company profile** or are picked on Review:
   - profile defaults: declarant CUI, our delivery address (county code, town, street) = route end,
     default purpose code 101 (Comercializare);
   - border crossing (PTF 1-38) = route start for AIC, picked from a list on Review (default: the
     most likely crossing for the loading country, e.g. DE/HU → 1 Petea or 38 Borș 2);
   - transport date = CMR date, editable; vehicle ≥ 2.5 t assumed yes (a CMR truck), toggle on Review;
   - unit of measure: the model returns the text unit, code maps it (kg → KGM, pcs/buc → H87,
     m² → MTK, unknown → asks on Review).
3. **Currency:** the XML needs lei excl. VAT. The backend converts with the **BNR rate of the
   invoice date** (public BNR XML feed, no company data sent) and shows the rate on Review;
   the user can override it. Offline: the rate is a required manual field.
4. **Extraction is one AI call per document** (the template runner takes one image per call),
   merged in code. Cross-document checks (CMR vs invoice weight, plate, date) are code, and a
   mismatch is a warning.
5. **Field colours come from code, not from model confidence.** Red = validator error or a
   required field empty. Amber = validator warning or cross-document mismatch. Green = passes.
   "Unsure" = the model left the field empty. The Claude fallback (SHOULD) triggers on required
   fields still empty or failing after the small model.
6. **Slow model / no internet:** `POST /shipments/:id/extract` stays synchronous with the
   template's 120 s AI timeout and a clear loading state. The ANAF company lookup and BNR rate
   degrade to a warning when offline, never a crash.
7. **Demo data:** we make our own German invoice + CMR with the planted flaws (plate with spaces,
   NC code missing on line 2, weight mismatch), plus real redacted documents for the test set.
   A seed script creates one already-declared shipment dated 4 days ago for the countdown part.

### 2.2 Architecture (fits the template)

```
Android app (Expo)  ──HTTP──▶  backend (Fastify + SQLite)  ──▶  local VLM (LM Studio)
 screens call                   shipments module: rules,            reads documents only
 web/services/shipments.ts          validators, XML, audit             (OpenAI-compatible API)
 and runAi()                    ai task: shipment-extract
                                ANAF company lookup (public, no key)
```

- **The model reads; code decides.** The model's only job is documents → JSON. Every rule,
  check and the XML are deterministic code with tests.
- **Validation lives on the server only**; the app displays results.
- **Model choice:** the template's LFM does **not** list Romanian. Test in hour one, on
  Romanian + German documents: Qwen3-VL-2B (Qwen3 covers 119 languages; Romanian named only in
  secondary sources), LFM-VL, and RoQwen3-VL-2B (OpenLLM-Ro). Swapping is an `.env` change.
  LM Studio warns structured output is unreliable below 7B: keep the template's parser + retry.

### 2.3 Demo script (live)

1. New shipment → photograph a German supplier invoice and a CMR.
2. "Read documents" → Review: summary says *UIT required: 1,240 kg > 500 kg, intra-EU
   acquisition, 15-day UIT*; 2 errors caught (plate with spaces, missing NC code on line 2),
   1 warning (CMR and invoice weights differ).
3. Fix both, keep the warning → Approve.
4. XML: *valid against ANAF schema v2* → **Send to ANAF** → status *in processing → ok* →
   UIT issued, countdown *15 days left*.
5. On the presentation view the driver side (right) switches from *Waiting for the office* to
   the UIT and QR code the moment ANAF answers; Aron holds up the real phone showing the same.
   Driver taps *Delivered*; the office confirms and both sides show it closed. Show the audit log.
6. Close with the roadmap (real ANAF filing with the certificate). Keep a recorded backup video.

### 2.4 Success criteria (measure, never invent)

- On ~20 test documents (real redacted + generated): share of shipments that reach a valid XML,
  per-field accuracy, share needing no human edit, and time vs manual typing. Show only measured numbers.
- `npm run ai:smoke` valid-output rate near 100% for the extraction task.

### 2.5 Data model (shipment ↔ ANAF XML v2)

| App field | XML (namespace `mfp:anaf:dgti:eTransport:declaratie:v2`) |
|---|---|
| Declarant CUI (company profile) | `eTransport/@codDeclarant` |
| Operation type | `notificare/@codTipOperatiune` (10 AIC, 12 LHI, 14 SCI, 20 LIC, 22 LHE, 24 SCE, 30 TTN, 40 IMP, 50 EXP, 60 DIN, 70 DIE) |
| Goods lines | `bunuriTransportate` (1..n): `codScopOperatiune`, `codTarifar` (NC, 4/6/8 digits), `denumireMarfa`, `cantitate`, `codUnitateMasura` (UN/ECE, e.g. KGM), `greutateNeta`, `greutateBruta`, `valoareLeiFaraTva` |
| Partner | `partenerComercial`: `codTara` (ISO-2, Greece = EL), `cod`, `denumire` |
| Transport | `dateTransport`: `nrVehicul` (`[0-9A-Z]{2,20}`), `nrRemorca1/2`, `codTaraOrgTransport`, `codOrgTransport`, `denumireOrgTransport`, `dataTransport` |
| Route start / end | `locStartTraseuRutier` / `locFinalTraseuRutier`: exactly one of `@codPtf` (border crossing 1-38), `@codBirouVamal`, or `locatie` (`codJudet`, `denumireLocalitate`, `denumireStrada`, ...) |
| Documents | `documenteTransport` (1..n): `tipDocument` (10 CMR, 20 Factură, 30 Aviz, 9999 other + `observatii`), `numarDocument`, `dataDocument` |
| Later messages | `confirmare` (`tipConfirmare` 10/20/30), `modifVehicul`, `stergere`, `corectie` |

Allowed `codScopOperatiune`: op 10 → 101, 201, 301, 401, 501, 601, 703, 801, 802, 901, 1001,
1101, 9901; op 20 → 101, 301, 703, 801, 802, 9901; op 30 → 101, 704, 705, 9901; others → 9999.
Schematron essentials: partner in the EU for 10/12/14/20/22/24/60/70, RO for 30, non-EU for
40/50; customs office required for 40/50; NC, net weight and value required except ops 60/70;
gross ≥ net. Full rules: `docs/etransport/anaf-reference/`.

**UIT format:** 16 characters `[0-9ACDEFHJKLMNPQRTUVWXY]{14}[0-9]{2}`; the last two digits are
the last two digits of the sum of the ASCII codes of the first 14 characters.

Shipment status: `draft → needs_review → ready → submitted → declared → delivered → closed`
(`submitted` = waiting for ANAF; a `nok` answer returns it to `needs_review`); `expired` is derived from
the UIT start date + validity, never stored.

### 2.6 Backend contract (agree before coding)

As built (details and status codes: `backend/README.md`). ✓ = on main.

```
✓ GET    /shipments                     list (operator login)
✓ POST   /shipments                     create draft
✓ GET    /shipments/:id                 one shipment (audit log included)
✓ POST   /shipments/:id/documents       one photo (imageBase64) + type
✓ GET    /shipments/:id/documents/:documentId/image   the stored photo
✓ POST   /shipments/:id/extract         AI task shipment-extract + all checks → fields + checks
✓ PATCH  /shipments/:id                 edit fields (plate, driverId too) → re-run checks
✓ POST   /shipments/:id/approve         only if no errors
✓ GET    /shipments/:id/xml             XML + ANAF XSD + Schematron result
✓ POST   /shipments/:id/submit          send XML to ANAF (simulator) → poll status → UIT
✓ GET    /drivers                       driver list (no login: drivers have none, demo shortcut)
✓ GET    /drivers/:driverId/trips       driver: own trips with UIT, no prices / supplier
✓ POST   /drivers/:driverId/trips/:tripId/delivered   driver marks delivered
✓ POST   /shipments/:id/vehicle         (SHOULD) vehicle change → ANAF modifVehicul (DELETE .../truck-change refuses)
✓ POST   /drivers/:driverId/trips/:tripId/truck-change   driver reports a new truck
✓ POST   /drivers/:driverId/trips/:tripId/documents      driver sends a photo (papers: invoice / CMR / aviz; road: CMR / aviz)
✓ POST   /drivers/:driverId/shipments  { plate }         driver starts papers at loading (draft for the office)
✓ GET    /exchange-rates/:currency      BNR rate (values from EUR invoices are converted on /extract)
✓ POST   /shipments/:id/confirm         (SHOULD) full / partial / rejected → ANAF confirmare → closed
```

### 2.7 Frontend (decided in Dávid's design brainstorm, 2026-12-05)

**Platforms and owners.** One Expo codebase, two builds:
- **Operator = web** (Expo web on the office laptop): **Dávid**.
- **Driver = Android app** (role `driver`): **Aron**. The driver screens must also run in the
  web build (presentation view), so no Android-only APIs in them and a max width (~390 px).
- Backend is out of scope for the frontend work for now: build against mock data
  (`USE_MOCK` flag in the services), switch to the routes in §2.6 when they land.

**Look "C · Road sign"** for both sides: EU road-sign blue `#0B4EA2`, sign yellow `#FFCE00`,
ink `#0A0A0A`, surface `#ECEEF1`, white cards, error `#D7261E`, success `#1C7C3C`; Barlow for
text, Barlow Condensed for headings, labels, buttons and codes (uppercase only for short labels
and buttons). Colours and fonts only from `frontend/src/theme/tokens.ts`. No violet, gradients,
glass or invented stats. Status always icon + word; tap targets ≥ 48 dp.

**Operator (web): a human-in-the-loop inbox, following the 9-step workflow.** Automation runs
the steps; the operator only decides:
- **Inbox**: "Needs you" cards, one decision each (fix fields → Review, approve a truck change,
  decide on an expiring UIT, confirm a delivery, *Approve all* for clean shipments), plus a calm
  "Running" view (on the road, delivered awaiting close). Shipment list by status lives here.
- **Review** (the hero screen, wide): document on the left, fields on the right; summary card
  (UIT required + reason, error/warning counts) → "Needs your attention" first → groups
  (Operation, Partner, Goods, Transport, Route, Documents). Labels show English + the Romanian
  SPV term. **The operator picks the truck plate and the driver here, before sending** (the plate
  is part of the XML), then Approve → Declaration (XML + Send to ANAF simulator).
- **ShipmentDetail**: UIT + countdown, driver, actions (vehicle change, confirm delivery),
  timeline, audit log.

**Driver (Android): MyTrips → TripDetail**, four states:
1. *Waiting for the office* (assigned on Review, no UIT yet): route, client, plate.
2. *Declared*: yellow UIT block with the code, a **real QR code** (`react-native-qrcode-svg`),
   countdown (amber at 2 days, red at 1), "valid until"; buttons **DELIVERED** (MUST) and
   **TRUCK CHANGED** (SHOULD).
3. *Delivered, waiting for the office*.
4. *Trip closed by the office* (after the operator confirms).
The driver never sees prices or supplier details.

**Presentation view (layout A)**: one web page on the projector, two parallel screens: the
operator's real screens on the left (~70%), the driver's real screens on the right (~30%, in a
phone frame), same live data; each side keeps its own login. Aron's real phone shows the same
state at the "UIT arrives" moment. No time fast-forward: office → driver is instant; near-expiry
states come from seed data.

**Shared components**: `UitCountdown({ startDate, validityDays })` and `StatusBadge({ status })`
(Aron builds, both sides use); `FieldRow`, `GoodsLineCard`, `CheckSummary`, `DocumentViewer`
(Dávid).

```
frontend/src/
  navigation/types.ts, RootNavigator.tsx      EDIT (shared): role "driver" → driver stack
  screens/shipments/  Inbox, Capture, Review ★, Declaration, ShipmentDetail   (Dávid, web)
  app/screens/     MyTripsScreen, TripDetailScreen                          (Aron, Android)
  components/         UitCountdown, StatusBadge, UitQr (Aron); FieldRow, GoodsLineCard,
                      CheckSummary, DocumentViewer (Dávid)
  services/           shipments.ts (Dávid), driver.ts (Aron), web-safe token storage (Dávid)
  types.ts, theme/tokens.ts, config/project.ts  EDIT (shared)
  delete: HomeScreen, ItemDetailScreen, services/items.ts
```

### 2.8 Team split (proposal)

| Who | What |
|---|---|
| Dávid | Operator frontend on the web (inbox, capture, review, declaration, detail, presentation view) |
| Aron | Driver frontend on Android (my trips, trip detail, UIT + QR + countdown), shared tokens |
| 1 | Backend: shipments module, rules, validators, XML, ANAF simulator, driver routes, audit |
| 1 | AI: extraction task, model test and choice, evaluation |
| 1 | Data: test documents, NC high-risk list, ANAF reference, sample shipments |
| 1 | Pitch, demo script, testing, backup video |

---

## 3. The problem (research)

- Romania has the **lowest enterprise AI adoption in the EU: 5.2%** (EU 20%, Eurostat 2025);
  ~25% of firms pay for cloud vs ~53% in the EU.
- New ANAF systems (e-Factura, SAF-T, RO e-TVA, e-Transport) turn paper into retyping work.
- Road freight: ~48,000 firms, 19,000 with a single truck _(secondary, UNTRR)_.
- e-Transport sanctions _(secondary, ANAF data via press)_:

  | Period | Sanctions | Fines | Confiscations |
  |---|---|---|---|
  | 2024 | 1,607 | 24.9M lei | > 180M lei |
  | 2025 | 1,266 | 26.2M lei | 2.8M lei |
  | Q1 2026 | 484 | ~10M lei | 0.9M lei |

  ~80% of the fines' value every year: undeclared transports, expired UITs, and goods declared
  as transit but unloaded in Romania. Average ~20,700 lei per sanction, i.e. almost every fine
  is at the 20,000 lei legal minimum. No figures after Q1 2026 published yet.
- Scale _(ANAF release)_: **2,821,673 UITs in one month (March 2025), 37,011 companies
  declaring** (78% international, 22% domestic high-risk). Same month: 13,056 vehicles
  checked on the road.
- **Honest framing:** ~1,300 sanctions vs. ~30M UITs a year ≈ 0.004% _(our estimate)_. The pain
  is **every declaration is manual work, and one slip costs at least 20,000 lei**; carriers
  report 15-60 min lost per rejected or late UIT _(secondary, UNTRR)_. Never claim "companies
  constantly make mistakes". Do not use the press figure "64,544 / 83,523 declared transports"
  (2024 / 2025): it contradicts the monthly UIT count.
- **Invalid XML is not what gets fined.** ANAF rejects it (`nok`) and issues no UIT; the fine
  comes when the truck moves without a valid UIT, the UIT expires, or goods don't match.
- **What firms pay:** the software is cheap (SmartBill from €5.84/month + €1.99/month
  e-Transport add-on ≈ €94/year; Oblio's e-Transport is free). The cost is the person who
  retypes every foreign invoice and CMR, which no tool does.
- **Sponsor (BMW):** there is **no public record of ANAF fining BMW** (ANAF doesn't name fined
  firms), so never state a BMW loss figure. True and usable: new cars trucked in from Germany
  or Hungary (Debrecen, the only iX3 plant) are intra-EU acquisitions the Romanian buyer must
  declare, one UIT does not cover a car carrier whose cars go to different buyers, and BMW
  passed 5,000 Romanian registrations in 2025. ANAF does watch car imports through
  e-Transport: it caught a Prahova second-hand dealer (435 EU cars, 8.8M lei VAT loss,
  1.23M lei fine). Labelled scenario _(our estimate)_: ~600 car-carrier loads a year; a 2nd undeclared
  load within 12 months also confiscates 15% of ~€480k of cars ≈ €72k on one truck. BMW's only
  public declaration penalty is US, not ANAF: $23.7M settlement (1 Dec 2026) over X7 roof
  rails declared to US customs with the wrong origin, no admission of liability.
- Accountants report not being able to finalise a UIT because the foreign supplier's documents
  are missing _(secondary, infotva/portalcontabilitate)_.

---

## 4. RO e-Transport essentials (checked against ANAF texts)

**What:** ANAF's system tracking road transport of goods to fight VAT fraud. Each declared
shipment gets a **UIT** code; the truck may only move with it.

**History:** OUG 41/2022 (domestic high-risk goods from 1 Jul 2022, fines from 2023) →
OUG 115/2023 (all international transport from 15 Dec 2023, fines from 1 Jul 2024) →
OUG 129/2024 (graduated confiscation, corrections after expiry, sanctions register) →
OUG 29/2025 (GPS fines suspended to 31 Dec 2025; they apply from 2026 _(secondary)_). No 2026 act found.

**Scope:**
- All international road transport, all goods (AIC, LIC, import, export, lohn, call-off stock, warehousing).
- Domestic: only high-fiscal-risk goods by NC code (OPANAF 802/2022: vegetables 0701-0714,
  fruit 0801-0814, drinks 2201-2208, salt/stone 2505, 2517, clothing 6101-6117, 6201-6212,
  6214-6217, footwear 6401-6405, rebar 7213, 7214). Any such item puts the whole load in scope.
- **Threshold (OPANAF 1337/2024 art. 1(4)):** vehicle of at least 2.5 t, carrying a consignment
  **over 500 kg gross OR over 10,000 lei** (excl. VAT).
- Excluded: postal parcels, excise goods under EMCS, military/diplomatic. No general courier exemption.

**Who declares:** the owner of the goods, not the carrier. Intra-EU acquisition → Romanian
buyer; intra-EU delivery → Romanian seller; import → consignee on the import customs
declaration; export → consignor on the export declaration; domestic high-risk → Romanian
seller. A mandated representative (forwarder, accountant) may declare via SPV. The carrier
gets the UIT, transmits GPS for the whole route, and the driver shows the UIT on request.

**Timing:** declare at most 3 calendar days before the declared start, at the latest at
departure or at the border. **UIT valid 5 calendar days; 15 for intra-EU acquisitions and some
storage/call-off operations**, from the declared start date. Before departure anything can
change; after departure only vehicle/plate. Goods, quantity and value corrections until the 25th
of the following month (carriers say the app does not support this yet _(secondary)_). After
delivery: confirmed / partially confirmed / rejected; no answer = confirmed. Trip overruns
validity → reject and declare again.

**Sanctions:** legal entities 20,000-100,000 lei per offence (not declaring, expired UIT, wrong
quantity, missed vehicle update, late declaration). Confiscation of the undeclared goods' value
within 12 months of the first fine: 2nd offence 15%, 3rd 50%, 4th+ 100%. Drivers 5,000-10,000 lei.

---

## 5. Technical reference

- Index of all e-Transport material (official, derived, demo) and what is still missing: `docs/etransport/README.md`.
- Official files in the repo: `docs/etransport/anaf-reference/` (XSD v2 of 2023-01-26,
  Schematron v2.0.2 of 2024-08-12, 7 official v2 examples). All examples pass the XSD with 0 errors.
- **Offline validation works** with the XSD (any XML library) and the Schematron (XSLT-based).
  There is no public sandbox: ANAF's `/test/` API also needs a certificate-backed OAuth token.
- API (production product only): `https://api.anaf.ro/{test|prod}/ETRANSPORT/ws/v1/`
  `upload/ETRANSP/{cif}/2` (XML ≤ 5 MB) → `index_incarcare` + UIT; `stareMesaj/{id}` (ok / nok /
  in prelucrare); `lista/{days}/{cif}`. OAuth2 via `logincert.anaf.ro` with a qualified certificate.
- ANAF company lookup (public, no key): `POST https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva`
  _(limits ~100 CUIs/request, ~1 request/s, secondary)_.
- CUI check digit: weights 753217532 on the digits before the last; (sum × 10 mod 11) mod 10 =
  last digit; strip a leading "RO" _(from open-source validators, not an ANAF spec)_.

---

## 6. Market and competitors

| Who | What they do | What they don't |
|---|---|---|
| SmartBill (150-160k customers, ~€15M revenue 2024, Visma; e-Transport add-on from €1.99/month), Oblio (e-Transport free), Saga, WinMentor, FGO | Generate the declaration from a document already in the software (mostly sales), or a typed form | Read paper or foreign documents |
| Deloitte D.Tax, PwC | Platforms for importers with alerts | Big-firm tools; data still typed in |
| Procesio eTransport HUB | Free up to 30 UIT/month | Needs Excel input |
| GPS providers (TrackGPS, Wialon, Frotcom) | Send GPS for existing UITs | Don't create declarations |
| Couriers (DPD, FedEx, Essers) | Push declaration and plate updates onto the customer | n/a |
| Klippa | CMR OCR | No RO e-Transport |

**No product found that uses OCR/AI to create e-Transport declarations.**
Unserved segment: **intra-EU acquisitions and imports**, where data arrives on a foreign invoice
and CMR before anything is in the ERP. Threat: SmartBill already reads receipts and could add
this; our defence is multilingual transport-document reading, lifecycle tracking, and working
next to any ERP. We replace the **e-Transport step** (SPV form or SmartBill module) for inbound
goods and keep working next to whatever accounting software the client uses.

**Why not just ChatGPT/Claude:** it is confidently wrong and validates nothing; it doesn't
produce or file ANAF's XML; it doesn't remember shipments or watch expiries; shipment papers
hold trade secrets; pasting documents one by one doesn't scale; no audit trail; costs per use.
Big models read better, so they are our opt-in fallback, not our product.

**Beyond Romania:** Hungary's EKÁER (since 2015, the model for RO e-Transport, now mainly
risky goods, fines up to 40% of the goods' value), Poland's SENT (sensitive goods + GPS), EU
eFTI from 9 July 2027, e-CMR spreading (Serbia, North Macedonia, Montenegro, Albania joined in
2026 _(secondary)_). The core (documents → shipment → checks → review) is the same everywhere;
only the national output adapter changes.

---

## 7. Open questions

1. **What machine runs the model at the demo (GPU? RAM?), and does the venue have internet?**
   Decides whether a 2B vision model answers in seconds or minutes, whether a ≥ 7B model is
   possible, and how much the offline fallbacks in 2.1b matter.
1. Which model reads Romanian and German shipment papers well enough? (hour-one test)
2. Product name.
3. Do we have real (redacted) CMRs and foreign invoices for testing? Who collects them?
4. PoliHack judging rubric (ask the organisers).
5. Anyone on the team or a mentor with an SPV account and certificate, for one real upload?
6. Roles: the template has `user` / `admin`; add `driver` (operator = `user`)?

---

## 8. Glossary (EN / RO)

| English | Romanian |
|---|---|
| invoice | factură |
| delivery note | aviz de însoțire a mărfii |
| consignment note | CMR / scrisoare de trăsură |
| receipt | bon fiscal / chitanță |
| tax office / taxpayer portal | ANAF / SPV (Spațiul Privat Virtual) |
| tax ID | CUI / CIF |
| VAT, excl. VAT | TVA, fără TVA |
| declaration | notificare / declarație |
| validity, expired | valabilitate, expirat |
| correction, deletion | corecție, ștergere |
| confirmation (full / partial / rejected) | confirmare (confirmat / confirmat parțial / infirmat) |
| vehicle change | modificare vehicul |
| intra-EU acquisition / delivery | achiziție / livrare intracomunitară (AIC / LIC) |
| domestic transport | transport național (TTN) |
| high-fiscal-risk goods | bunuri cu risc fiscal ridicat |
| NC / tariff code | cod tarifar (cod NC) |
| gross / net weight | greutate brută / netă |
| unit of measure | unitate de măsură |
| plate number, trailer | număr de înmatriculare, remorcă |
| border crossing point | punct de trecere a frontierei (PTF) |
| customs office | birou vamal |
| sender / consignee | expeditor / destinatar (**expeditor = sender, not forwarder**) |
| buyer, supplier | beneficiar / cumpărător, furnizor |
| carrier | transportator / operator de transport |
| freight forwarder | casă de expediții |
| accounting firm | cabinet de contabilitate |
| mandated representative | împuternicit |
| qualified digital certificate | certificat digital calificat |
| fine, confiscation | amendă, confiscare |

---

## 9. Sources

- ANAF e-Transport guide 2025: https://static.anaf.ro/static/10/Anaf/AsistentaContribuabili_r/Ghid_RO_e_Transport_2025.pdf
- OPANAF 1337/2024 (procedure): https://static.anaf.ro/static/10/Anaf/legislatie/OPANAF_1337_2024.pdf
- OPANAF 802/2022 (high-risk goods): https://static.anaf.ro/static/10/Anaf/legislatie/OPANAF_802_2022.pdf
- ANAF Cluj note on OUG 129/2024: https://static.anaf.ro/static/3/Cluj/20241206123416_cj_e-transport_06dec2024.pdf
- XSD v2: https://mfinante.gov.ro/static/10/eTransport/schema_ETR_v2_20230126.xsd
- ANAF e-Transport endpoints: https://static.anaf.ro/static/10/Anaf/Informatii_R/Servicii_web/url_eTransport.html
- ANAF OAuth: https://static.anaf.ro/static/10/Anaf/Informatii_R/Servicii_web/servicii_oauth.html
- ANAF web services (company lookup): https://static.anaf.ro/static/10/Anaf/Informatii_R/Servicii_web/servicii_sincron.html
- anafpy e-Transport API notes: https://anafpy.readthedocs.io/en/latest/anaf-reference/etransport/api/
- Fines 2025: https://startupcafe.ro/e-transport-2026-antifrauda-anaf-a-dat-amenzi-de-aproape-2-milioane-eur-in-doar-trei-luni-principalele-abateri-101094
- Fines Q1 2026: https://blog.neofisc.ro/amenzile-ro-e-transport-au-ajuns-la-aproape-10-milioane-lei-in-primul-trimestru-din-2026/
- UNTRR complaints 2026: https://startupcafe.ro/ro-e-transport-2026-transportatorii-se-plang-de-blocaje-in-aplicatie-si-cer-suspendarea-amenzilor-apel-catre-ministerul-finantelor-103813
- Intra-EU acquisitions without documents: https://infotva.manager.ro/articole/infotva/e-transport-si-achizitiile-intracomunitare-cum-sa-asiguri-conformitate-fiscala-in-lipsa-documentelor-24243.html
- Eurostat AI use 2025: https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20251211-2
- Cloud adoption: https://www.brusselstimes.com/1951347/eu-cloud-computing-use-surges-adoption-triples-in-a-decade
- UNTRR haulier numbers: https://www.zf.ro/anuar-logistica-transporturi-2026/interviu-radu-dinescu-secretar-general-untrr-ponderea-costului-cu-23171620
- SmartBill e-Transport: https://www.smartbill.ro/e-transport
- SmartBill prices: https://www.smartbill.ro/preturi
- SmartBill revenue/customers: https://www.forbes.ro/?p=441093
- UIT volume March 2025: https://www.cabinetexpert.ro/2025-04-09/anaf-monitorizarea-transporturilor-rutiere-de-bunuri-in-luna-martie-2025-un-numar-de-2-821-673-coduri-uit.html
- Cars from the EU need a UIT per buyer: https://contabilul.manager.ro/a/30268/codul-uit-pentru-autoturisme-cumparate-din-strainatate-cine-declara-transportul-si-cand-nu-mai-este-necesar.html
- BMW Romania 2025 registrations: https://www.press.bmwgroup.com/romania/article/attachment/T0456220RO/645263
- BMW US customs settlement: https://saperauto.com/news/industry/bmw-will-pay-23-7-million-to-resolve-customs-allegations-over-x7-roof-rails/
- BMW Debrecen iX3: https://www.profit.ro/povesti-cu-profit/auto-transporturi/fabrica-bmw-de-langa-romania-nu-face-fata-comenzile-peste-asteptari-pentru-noul-ix3-electric-le-au-depasit-pe-cele-ale-motorului-cu-combustie-22204490
- Car-import case caught via e-Transport: https://www.digi24.ro/digieconomic/companii/frauda-de-9-milioane-de-lei-in-comertul-cu-masini-second-hand-un-dealer-a-vandut-435-de-autoturisme-fara-plata-corecta-a-tva-103485
- Average salary (INS, Sept 2026): https://www.profit.ro/taxe-si-consultanta/ce-salarii-au-romanii-castigul-salarial-mediu-brut-a-crescut-la-9-709-lei-domeniile-cu-cele-mai-mari-salarii-22720367
- Full numbers research: `docs/research-numbers.md`
- Oblio e-Transport: https://www.oblio.eu/integrari/e-transport
- Saga e-Transport: https://manual.sagasoft.ro/sagac/topic-81-e-transport.html
- Saga XML import: https://manual.sagasoft.ro/sagac/topic-76-import-date.html
- Deloitte D.Tax: https://www.deloitte.com/ro/en/services/tax/services/e-transport.html
- Procesio eTransport HUB: https://www.revistabiz.ro/procesio-lanseaza-etransport-hub-self-service-gratuit-pentru-imm-uri/
- DPD on e-Transport: https://dpd.com/ro/en/e-transport-pentru-afacerea-ta-tot-ce-trebuie-sa-stii-si-cum-te-putem-ajuta-2
- Klippa CMR OCR: https://klippa.com/en/ocr/logistics-documents/cmr-waybills
- EKÁER vs RO e-Transport: https://www.europeanpapers.eu/e-journal/national-esystems-combating-vat-evasion-intra-eu-trade-hungary-eaker-romania-ro-etransport
- eFTI regulation: https://transport.ec.europa.eu/transport-themes/logistics-and-multimodal-transport/efti-regulation_en
- e-CMR 2026: https://trans.info/en/ecmr-in-2026-434860
- Qwen3: https://qwenlm.github.io/blog/qwen3/
- LFM2.5 languages: https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct
- OpenLLM-Ro: https://huggingface.co/OpenLLM-Ro
- LM Studio structured output: https://lmstudio.ai/docs/app/api/structured-output
- Review-queue practice: https://www.llamaindex.ai/blog/ocr-document-processing-review-queues
