# Frontend changes to make (backend → Aron, Dávid)

What changed in the backend and what the apps must do about it. Newest first.

- **Aron:** driver Android app (`frontend/src/app/screens`, `app/services/driver.ts`).
- **Dávid:** operator web (`frontend/src/web/screens`, `web/services/shipments.ts`, `web/logic/inbox.ts`).

How to use it:
- Dominik's agent adds a section per backend change, with what changed, the error codes, and a
  checkbox per owner.
- When you finish yours, tick it with your commit, `- [x] ... (abc1234)`, in the same push.
- Questions go to Dominik's section in `docs/HANDOFFS.md`.
- `frontend/src/types.ts` is a shared file: whoever adds a field says so in the commit message;
  the other one pulls first.

---

## 10. Clean look on the office web + simpler Capture (2026-12-05, Dominik)

- Office web only (`theme/look.ts` decides; the driver app keeps the road-sign look): white page,
  blue buttons and soft blue highlights, thin grey lines, small corners (`radius` 4/6/8), font **Inter** (new package
  `@expo-google-fonts/inter`: run `npm install` after pulling), button and tab labels in plain case
  (`buttonText` token). It starts in light mode; Settings can still pick dark.
- Capture: one "Add photo or PDF" button per paper (`web/services/pickFile.ts`, `pickPdf.ts` deleted);
  "Who sent it?" folded to "Sent by: Office · Change" (`SourcePicker`, also in the e-mail box);
  the delivery note opens from a "+ Add a delivery note (optional)" link; smaller thumbnails.

### Dávid (operator web)
- [ ] Pull and `npm install` before you touch Capture, `SourcePicker`, Inbox tabs or the theme files.

### Aron (driver app)
- [x] Nothing to change: the driver look is the same. (`AppButton` reads `buttonText`: still capitals there.)

---

## 9. No login page (2026-12-05)

- Backend: `OFFICE_LOGIN=off` (default). Every office request without a valid token acts as one office
  account (`u-office`, role admin, cannot log in). `GET /me` answers with it. `OFFICE_LOGIN=on` brings the
  login back. A real token still works.
- Frontend (done in the same push): `LoginScreen.tsx` deleted, no Auth stack; the app asks `GET /me`
  at start and opens the tabs (server down: an error with "Try again"). Settings has no "Log out".
  `AuthContext` keeps only `state`, `retry`, `useCurrentUser()`; old saved tokens are cleared.

### Dávid (operator web)
- [ ] Pull before you touch `SettingsScreen.tsx` or `RootNavigator.tsx`; nothing else to change.

### Aron (driver app)
- [x] Nothing to change: the driver side never had a login.

---

## 8. No mock data; drivers are added by the office (backend `dc95833`, 2026-12-05)

- The backend starts **empty**: no demo shipments, **no drivers** (`GET /drivers` → `[]` on a new database).
  Old demo rows (`s-demo`, `s-clean-1`…, drivers `d-1`, `d-2`) are deleted once on start.
- New `POST /drivers` `{ name }` (logged-in operator or admin, 2–80 chars) → 201 `{ id, name }`; 400 bad name, 401 no login.
- No `AI_PROVIDER=mock`: `AiProviderName` is `"openai-compatible" | "anthropic"` (`frontend/src/types.ts`).
- Done in the frontend already (with Dominik's agent): Capture's "Use demo document" buttons and
  `assets/demo/*` removed, Settings "Reset demo data" card and its strings removed,
  `web/services/mockSeed.ts` → `web/logic/inbox.fixtures.ts` (inbox tests only).

### Dávid (operator web)
- [x] (a831797: Settings "Drivers" card + "Add driver" under Review's picker, picks the new driver) An "Add driver" form (e.g. in Settings or the driver picker of a shipment): `POST /drivers { name }`,
      then refresh the driver list. Until then: `npm run seed -- --driver "Name"` on the backend.
- [ ] Check Capture and Settings still look right without the removed parts.

### Aron (driver app)
- [ ] The driver picker shows an empty list until the office adds drivers: show a short "No drivers yet:
      ask the office" text. A saved `d-1` / `d-2` no longer exists ("Not you?" clears it).

## 7. Code fills empty fields from the text (backend `72910dc`, 2026-12-05)

No route, type or status changes. After Read documents, new ok `checks[]` entries when code filled a
field the AI left empty (the value is in the field as usual):
- `goods`: "Total weight (kg) 404 found in the invoice PDF's text: check it" (replaces "Total weight 126 kg found …")
- `partner.taxId`: "Supplier VAT number PT000000888 found in …'s text: check it"
- `partner.name`: 'Supplier set to Blachere Illumination SAS (FR94343829784), the foreign company on the invoice, not "BLACHERE ILLUMINATION ROMANIA": check it'
- `transport.plate`, `transport.trailerPlate`, `transport.carrierCode`, `transport.carrierName`,
  `transport.date`: "… found in the transport e-mail's text: check it"

### Dávid (operator web)
- [ ] Nothing to code if Review shows `checks[]` by field; check that the transport ok notes show next to those fields.

## 6. More reading checks (backend `e285c17`, 2026-12-05)

No route, type or status changes. New `checks[]` entries after Read documents:
- `partner.taxId`, warning: '"FR34382978400010" is not a VAT number of that country: enter the supplier's VAT number'
- `partner.name`, warning: "The supplier read is the invoice's buyer: enter the company that issued the invoice"
- `goods`, ok: "Total weight 126 kg found in the invoice PDF's text: check it"

### Dávid (operator web)
- [ ] Nothing to code if Review shows `checks[]` by field; check that `partner.taxId` and `partner.name`
      warnings show next to those fields.

## 5. New reading warnings (backend `ae1c76b`, 2026-12-05)

**What changed:** no route, type or status changes. `POST /shipments/:id/extract` gives new entries in
`checks[]`:
- `goods`, warning: "Values in EUR converted to lei at the BNR rate of …: … (check that the invoice is
  in EUR)" (was level `ok`)
- `goods`, warning: "No currency read for some lines: …" (that row's `valueLei` stays `null`)
- `goods`, warning: "Quantity × unit price is not the line value on …"
- `goods`, warning: 'NC code "A -> …" does not match the invoice's legend: …'
- `partner.country`, ok or warning: "Supplier country DE taken from the VAT number" / "…but the VAT number
  starts with DE: check it"

### Dávid (operator web)
- [x] (checked by Aron 12-05: Review's `partner.country` row takes its check via `checkFor`) Nothing to code if Review already lists every `checks[]` entry by field; check that a
      `partner.country` warning shows next to the supplier's country.

## 4. Delivered waits for a truck change; remove a wrong page; goods note reworded (backend `0fd4c79`, `b35796e`, `6db39cc`, 2026-12-05)

**Why:** the server now matches the phone (no Delivered while the office has not answered a truck
change), the operator can take out a page uploaded by mistake, and the goods note has no AI wording.

| Where | Change |
|---|---|
| `POST /drivers/:driverId/trips/:tripId/delivered` | new 409 **`TRUCK_CHANGE_PENDING`** while the trip's `truckChange` is set ("The office has not answered the truck change yet"). Works again once the office sends (`POST /shipments/:id/vehicle`) or refuses (`DELETE /shipments/:id/truck-change`) it |
| `DELETE /shipments/:id/documents/:documentId` | **new**, operator / admin. Draft / in review only (else 409 `WRONG_STATUS`); unknown shipment or document → 404. Removes the document and its stored file (its `uri` is 404 afterwards), audit "Document removed (<kind>)". Answers the `Shipment`. Fields already read stay as they are, **and so do `fieldSources` that point to the removed document**: tap Read documents again to re-read the rest |
| `goods` ok note | now "Goods names in Romanian made from the invoice's text: check them" (text only) |

### Aron (driver app)
- [x] (nothing to code: Trip shows any refusal with the server's message, `errorMessage`) Delivered is already hidden while `truckChange` is set (`f49d725`); if the phone ever gets 409
      `TRUCK_CHANGE_PENDING`, show its message.

### Dávid (operator web)
- [x] (`7a87fca`..`91d425f`) "Remove page" on each document (Capture / Review, draft and in review only): confirm first, then
      `DELETE /shipments/:id/documents/:documentId`; show the 409 message; suggest Read documents again.
- [x] (checked: no app code matches the note text) Nothing to do for the reworded note unless the app matches its text.

---

## 3. Extractor: PDF invoices, the transport e-mail, trailer plate, border from text, Romanian names (backend `0cec0b1`, 2026-12-05)

**Why:** most invoices reach the office as **PDF e-mails**, and the buyer's **transport e-mail** names
the carrier, the truck **and trailer** plates, the date and the border crossing. Now the backend
reads both. It maps the written border to ANAF's code, asking when the name is ambiguous, and
gives each goods row a generic Romanian name (ANAF's `denumireMarfa`).
Details: `docs/etransport/WORKFLOW.md` §7.

**Backend contract** (all additive):

| Where | Change |
|---|---|
| `POST /shipments/:id/documents` | new body field `pdfBase64` (base64 or `data:application/pdf;base64,…`). Send **exactly one** of `imageBase64`, `pdfBase64`, `uri`. Not a PDF → 400 `UNSUPPORTED_FILE`. Same body limit as photos |
| `GET /shipments/:id/documents/:documentId/image` | serves the PDF with `content-type: application/pdf` (the document's `uri` is the same as for a photo). The viewer must open a PDF instead of an `<Image>` |
| `POST /shipments/:id/request` | **new**. Body `{ text: string (≤ 20,000), source?: "buyer" \| "supplier" \| "carrier" \| "office" }` (default `"buyer"`). Stores the pasted e-mail; empty text removes it. Draft / in review only (else 409 `WRONG_STATUS`). Answers the `Shipment` |
| `Shipment.transportRequest` | **new**: `{ text, source, addedBy, addedAt } \| null` (absent on older rows) |
| `POST /shipments/:id/extract` | also reads the e-mail; works with **only** the e-mail. 409 `NO_PHOTOS` = no photo, no PDF, no e-mail. New 409 **`NO_TEXT`**: the only files are PDFs without text (scans): the message says "upload a photo" |
| `Shipment.transport.trailerPlate` | **new** `string \| null` (optional). `PATCH` may send it; **left out = kept** (like `carrierCode`). Goes to ANAF as `nrRemorca1`. Bad format → error check on `transport.trailerPlate` |
| `Shipment.fieldSources` | new key `"transport.trailerPlate"`; `from` can now be **`"request"`** (read from the e-mail, `documentId: "request"`) |
| `route.borderCrossing` | filled from the written name when it is clear (`"Borș 2 (A3)"` → 38). New **warnings** on `route.borderCrossing`: `"Bors" may be 2 Borș or 38 Borș 2 - A3: pick the crossing`, `"…" is not a border crossing in ANAF's list: pick it`, `The papers say 38 …, the crossing picked is 1 Petea` (a crossing the operator picked is never overwritten) |
| other new checks | `transport.date` warning (e-mail vs CMR date), `transport.plate` warning (e-mail vs CMR truck), `documents` warning (scanned or very long PDF), `goods` ok note "Goods names in Romanian made from the invoice's text: check them" |
| `goods[].description` | now the **generic Romanian name in capitals** (e.g. `PLACI CERAMICE PENTRU PARDOSEALA`) when the model gave one; else the invoice's text |

### Dávid (operator web)
- [x] (1169cd5) `frontend/src/types.ts` (shared): `transport.trailerPlate?: string | null`, `transportRequest?: {…} | null`
      on `Shipment`; `"request"` in `FieldSource.from`; `"transport.trailerPlate"` in the field keys.
- [x] (3176a37; web only, see GAPS) Upload (Capture / ShipmentDetail): accept **PDF** next to photos (web file picker
      `accept="image/*,application/pdf"`), sent as `pdfBase64`; show the 400 `UNSUPPORTED_FILE` message.
- [x] (3176a37, 967a50c) Document viewer / thumbnails: a PDF opens in the browser (new tab or `<iframe>` on web) with a
      "PDF" tile instead of an image thumbnail. The file comes from the same `uri` (needs the auth header:
      fetch it as a blob, then open the blob URL).
- [x] (ec285cc, 967a50c) "Transport e-mail" box (draft / review): a multi-line paste field + the "Who sent it?" picker
      → `POST /shipments/:id/request`; show the stored text (collapsed) with its source / who / when, and
      a "Remove" (empty text). Then Read documents as today.
- [x] (f84ff61) Review: a **Trailer plate** field next to the truck plate (optional; send it in the `transport` PATCH).
- [x] (1169cd5, f84ff61) Review sources: show `from: "request"` as "from the transport e-mail".
- [x] (f84ff61) Review: the border picker shows the new `route.borderCrossing` warnings (picking a crossing clears them).
- [x] (ec285cc) Handle 409 `NO_TEXT` on Read documents (show its message).

### Aron (driver app)
- [x] Nothing to change. (`DriverTrip` does not carry the trailer plate; ask Dominik if the driver should see it.) (checked; trailer plate on the phone is open: Aron decides)

### Roby (AI)
- [ ] `npm run ai:accuracy` (see `HANDOFFS.md`).

---

## 2. Where each paper and field came from (backend `9c381c1`, 2026-12-05)

**Why:** papers reach the office in several ways, and the operator must see where each came from:
- the **buyer** company sends the invoice to the office (e-mail, hand-over, scan)
- the foreign **supplier** e-mails it straight to the office
- the **carrier** or forwarder sends it
- the **driver** is handed the papers at loading and photographs them ("Send papers")
- the driver sends a CMR / aviz photo **during the trip**

Each field also says which paper or person set it last, so a wrong value can be traced.

**Backend contract** (all additive, older rows may lack them):

| Where | New field |
|---|---|
| `Shipment.documents[]` | `source`: `"buyer" \| "supplier" \| "carrier" \| "office" \| "driver_loading" \| "driver_road"`, `addedBy` (operator e-mail or `"Driver <name>"`), `addedAt` (ISO time). Without `source` (older rows): `byDriver && fromRoad === false` → driver_loading, `byDriver` → driver_road, else office |
| `POST /shipments/:id/documents` | optional body field `source`: `"buyer" \| "supplier" \| "carrier" \| "office"` (default `"office"`; driver sources → 400) |
| `Shipment.fieldSources` | per field key (`partner`, `goods`, `transport.plate`, `transport.carrier`, `transport.date`, `route.endAddress`, `route.borderCrossing`, `driverId`): `{ from: "invoice" \| "cmr" \| "aviz" \| "driver" \| "operator", documentId, by, at }`. Read documents sets the paper it read; an edit sets `operator` only for the parts whose value changed |

Where each value comes from:

| Field | Where it comes from | Recorded as |
|---|---|---|
| Supplier (name, country, VAT) | invoice (else CMR box 1); operator edit | `fieldSources.partner` |
| Goods rows: NC, quantity, unit, **weight**, value | invoice lines + legend + invoice total weight (else a CMR / aviz with goods); value → lei at BNR; operator edit | `fieldSources.goods` |
| **Truck plate** | CMR box 25; the driver at "Send papers"; the invoice only when nothing else; operator edit; a truck change (driver reports, office sends) | `fieldSources["transport.plate"]` |
| Carrier (name, country, CUI) | CMR (else invoice); operator edit; CUI checked live at ANAF | `fieldSources["transport.carrier"]` |
| Transport date | CMR (else invoice); operator edit | `fieldSources["transport.date"]` |
| Delivery address | CMR box 3 (else the invoice's delivery address); operator edit | `fieldSources["route.endAddress"]` |
| Border crossing | operator picks from ANAF's list | `fieldSources["route.borderCrossing"]` |
| **Driver** | operator assigns; or the driver who sent the papers | `fieldSources.driverId`; the name from `GET /drivers` |
| UIT, start date, validity | ANAF (simulator) on submit | `uit`, `uitStartDate`, `uitValidityDays` |

### Dávid (operator web)
- [x] (e2bb664) `frontend/src/types.ts` (shared): add `source?`, `addedBy?`, `addedAt?` to `ShipmentDocument`
      and `fieldSources?` to `Shipment` (types above).
- [x] (776c18b) Capture / upload: a small picker "Who sent it?": Buyer / Supplier / Carrier (default: office),
      sent as `source`.
- [x] (776c18b) Documents list (ShipmentDetail, Review, document viewer): a label per paper, e.g. "From the
      supplier · ana@... · 14:32" or "From the driver at loading · Kovács István · 14:32" /
      "From the road". This replaces the `byDriver` "From the driver" label.
- [x] (0539666) Review: next to each field group, a quiet "from the CMR" / "from the invoice" / "typed by
      ana@..." / "from the driver" line; tapping a document source can open that photo
      (`documentId`).
- [x] (05b5e89) Inbox papers card: can use `source === "driver_loading"` (or the old rule).

### Aron (driver app)
- [x] Nothing to change: the driver routes fill `source` and `addedBy` themselves. (checked)

---

## 1. "No UIT needed" loads (backend `b7b954e`, 2026-12-05)

**Why:** below **500 kg gross and 10,000 lei** no declaration is needed (`docs/PROJECT.md` §4).
Before this, such a load could be sent to ANAF (a wasted UIT), and on the driver's phone it
showed "Waiting for the office… the UIT appears here" forever.

**The flow now:**
```
office: Read → Review ("No UIT needed" + reason) → Approve (driver assigned) → status `ready`
driver: sees the trip at once, "No UIT needed" → Delivered → status `delivered`
office: Confirm delivery (full / partial / rejected) → `closed`; nothing goes to ANAF
```
"No UIT needed" = `declarationNeeded?.required === false`. `null` means not worked out yet: that
is **not** "no UIT".

**Backend contract:**

| Route | Change |
|---|---|
| `GET /drivers/:driverId/trips` | each `DriverTrip` has a new field `declarationNeeded: { required: boolean; reason: string } \| null` (reason e.g. `"420 kg, 6,200 lei: below both thresholds"`) |
| `POST /drivers/:driverId/trips/:tripId/delivered` | also works on a `ready` trip when `declarationNeeded.required === false` |
| `POST /shipments/:id/submit` | 409 **`NOT_NEEDED`** when no UIT is needed (message names the reason); the shipment stays `ready` |
| `POST /shipments/:id/confirm` | on a `delivered` shipment without a UIT that needs none: closes at once, no ANAF message (audit line says so) |

### Aron (driver app)
- [x] `frontend/src/types.ts` (shared): add `declarationNeeded: { required: boolean; reason: string } | null`
      to `DriverTrip` (the `Shipment` type already has it). (43b9c2d)
- [x] `tripState.ts`: a new state, e.g. `"noUit"`, for `status === "ready" && declarationNeeded?.required === false`
      (before the `"waiting"` fallback). Put it first in `TRIP_ORDER` with `declared`, since it is drivable. (43b9c2d)
- [x] TripDetail for `noUit`: a calm notice "No UIT needed for this load" with the reason, and the
      **Delivered** button (same call as today). No UIT block, QR, countdown, TRUCK CHANGED or
      expiry reminder. (3642933)
- [x] MyTrips card: the badge / line "No UIT needed" instead of a countdown. (3642933)
- [x] Offline copy (`app/services/savedTrips.ts`) needs nothing: it saves whatever the trips route returns. (nothing to change; checked)

### Dávid (operator web)
- [x] (04b72b4, f44c9f3, 871d9f3) Review / ShipmentDetail when `declarationNeeded?.required === false`:
  - after Approve, no "Send to ANAF" button;
  - instead the line "On the driver's phone, no UIT needed";
  - if the button is still pressed, show the 409 `NOT_NEEDED` message.
- [x] (04b72b4) After the driver's Delivered: the existing "Confirm delivery" works as is; it closes without
      ANAF. A note like "No ANAF confirmation needed" helps.
- [x] (05b5e89, a6bb987, 04b72b4) Inbox: the "No UIT needed" section filters on `required === false` at any status. Consider
      showing only open ones (not `closed`), or the stage (waiting for driver / delivered).
- [x] (nothing to change) `web/services/mockSeed.ts`: the `notNeeded` mock shipment is `closed`; the real backend's
      `s-not-needed` is too. Nothing to change unless you want a live example (ask Dominik for
      a seeded `ready` one).

---

## Earlier backend changes the apps already follow (for reference)

| Backend | What | Who | State |
|---|---|---|---|
| `5d88e80` | Read documents groups invoice lines into ANAF **rows** by NC code; new `goods` notes and warnings on Review (legend, 10 → 8 digits, net = gross, invoice total, "Invoice X not used") | Dávid | FYI in `HANDOFFS.md` |
| `2c81e00` | Driver app offline: saved trips, "No internet" banner | Aron | built by Dominik, FYI |
| `cd82ad7` | Driver papers: `POST /drivers/:driverId/shipments`, `fromDriver`, `byDriver` / `fromRoad` photos | Aron, Dávid | done (`9b2a608`, `197a34a`) |
