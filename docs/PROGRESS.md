# Progress

One section per teammate. **After every phase** (a finished step you push), add a situation
report at the **top** of your own section, in the same push. Edit only your own section.
Rules: `AGENTS.md` → "Progress reports".

Report template (keep it short):

```markdown
### YYYY-MM-DD HH:MM · <phase name>
- **Done:** what works now
- **Changed:** routes, tables, types, shared files touched
- **Others must do:** who, what (or "nothing")
- **Next:** your next phase
- **Blocked by:** who/what (or "nothing")
```

| Who | Area | Current phase |
|---|---|---|
| Dominik (captain) | Backend: shipments, declaration, driver routes | Driver papers read automatically, office only fixes and gives the final okay; next: real-model run on the demo laptop |
| Roby | AI extraction (`backend/src/modules/ai`) | Invoice and CMR weight safeguards verified on case 02 with the local model. |
| Krisztian | ANAF simulator (`backend/src/modules/anaf`) | Simulator, research numbers, 6 test cases, pitch text and slides done (accuracy now Ministral 3B 98% in PITCH.md, empty-app demo); next: backup video, app name |
| Dávid | Operator web app (Expo web) | Driver plate required and synced to the phone; driver picked on New shipment; next: dress rehearsal on the shared backend |
| Aron | Driver Android app | Tested on the Android emulator; RO/EN switch stays rounded on Android; next: driver flow on the shared backend |

---

## Dominik: backend

Pipeline, built and left as a checklist: `docs/BACKEND.md`.

### 2026-12-06 · Repo tidy before hand-in
- **Done:** design notes moved `docs/superpowers/` → `docs/design/` (all links updated); old pitch files removed
  (`pitch-dark.pptx`, `solution-slides.pptx`, `template-CarrotFinder.pptx`, `session-summary.md`); benchmark
  screenshot renamed `accuracy-run-2026-12-05.jpeg`; README names the app CargoPass; venue IP out of `eas.json`.
- **For everyone:** before an APK build, put the backend address in `frontend/eas.json` (now an example IP).

### 2026-12-06 · Lines in metres keep their unit and quantity; both plates in one field split
- **Done:** on TEST-INV-26-02 (cable "10 m") the model left the quantity or the unit empty, changing run to run,
  and code guessed pieces (H87). Now: (1) a line missing its unit or quantity takes them from the invoice row
  printing its amount and price ("10 m | 4,89 | 48,90" → 10 MTR, PDF text and photo OCR); (2) still no quantity:
  value ÷ unit price when it comes out clean; (3) units are stored as ANAF codes (m → MTR, pièce → H87, kg →
  KGM), so Review shows what is declared; (4) "CJ 00 TST / CJ 01 TST" read into the truck field becomes truck +
  trailer. Live backend: the cable 10 MTR in 3 of 3 runs; case 01 Brașov 41 pcs / 630 kg and Sibiu 5 pcs / 168 kg,
  no errors. 5 new tests (362)
- **Changed:** `invoiceGoods.ts`, `textFallbacks.ts` (`fillUnits`), `extraction.ts` (`splitPlates`), tests.
  Goods `unit` is now the code (was the printed text); no route, table or shared type change
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · The driver picked on New shipment reaches Review
- **Done:** a shipment read at 11:27 reached Review with no driver although one was picked on New shipment (its
  history has no "Edited driverId"; cause not found: the server saves are in order). New shipment now remembers
  the picked driver and, on Read, saves it again first if the shipment lost it; the picker keeps showing it
- **Changed:** `frontend/src/web/screens/CaptureScreen.tsx` only
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · No unit / no net weight notes gone
- **Done:** an invoice line with no unit gets one quietly: kg (KGM) when the quantity is a fraction or equals the
  line's weight, else pieces (H87). When only the gross weight is printed, net = gross as before, now without the
  "No net weight" note (both weights are set). Demo papers read with no warnings from these two
- **Changed:** `shipments/invoiceGoods.ts`, tests. No route, table or type change
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · One load at a time: no Send papers while a trip is on the road
- **Done:** a driver with a trip on the road (UIT, expired UIT, or no UIT needed, not delivered) cannot send
  new papers: My trips greys out Send papers and says to tap Delivered first; the server refuses it too
  (409 `TRIP_RUNNING`, EN/RO message). A trip's own "add papers" on Trip detail is unchanged. 1 new test
- **Changed:** `drivers.service.ts` (`onTheRoad`, shared with Delivered), `tests/helpers.ts` (`finishTrips`: the
  seeded drivers start on the road), driverPapers + sources tests; app `MyTripsScreen`, `tripState.onTheRoad`,
  `strings.ts`, `driverErrors.ts`. No route, table or shared type change
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Made-up carrier CUIs accepted
- **Done:** a carrier CUI that ANAF's register does not know (our made-up test CUIs, e.g. 90020003) no longer
  gives an error or a warning. Also fixed: ANAF answers an unknown CUI with HTTP 404, which we read as "ANAF did
  not answer"; now it counts as not found. ANAF not answering no longer shows a warning either; an inactive
  company is still an error
- **Changed:** `companies/companyLookup.ts`, `shipments/runChecks.ts`, tests, `docs/BACKEND.md`. No route, table or type change
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Driver papers read automatically; the office only fixes and okays
- **Done:** after the phone sends all pages it calls the new `POST /drivers/:driverId/trips/:tripId/papers-sent`;
  the server runs Read documents + checks itself (audit "CargoPass (automatic)"). Errors → To fix, warnings →
  Check, all clean → Ready to send, where Approve all is the operator's final okay. Nothing goes to ANAF alone.
  A failed reading keeps the draft and the Papers card says why.
- **Changed:** new `backend/src/modules/shipments/autoRead.ts`, `Shipment.autoRead` (backend + `frontend/src/types.ts`),
  drivers routes/service, phone `SendPapersScreen` + `services/driver.ts`, web `logic/inbox.ts` + strings, tests
- **Others must do:** Aron: a new APK so the phone calls `papers-sent`; an old APK still works (office reads by hand)
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Back after Approve goes home, not to Review
- **Done:** Approve on Review resets the Shipments stack to Inbox → Declaration (UIT needed) or Shipment detail
  (no UIT), so the back arrow goes home instead of reopening the approved shipment's Review
- **Changed:** `frontend/src/web/screens/ReviewScreen.tsx` only
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Real Craiova / Târgoviște trip matches ANAF
- **Done:** both real trips (Blachere invoices + the UIT e-mail) now give what ANAF accepted, with the local model:
  Craiova 48 pcs, 676 kg net and gross, 45,375.16 lei, invoices 26118460 + 26118459; Târgoviște 5 pcs, 180 kg,
  34,149.14 lei, invoices 26118448 + 26118447. Same result from the split invoice PDFs and from Robi's 2-invoice PDFs.
  New: several invoices per shipment (phase 2; each invoice's weight and total checked on its own lines); a PDF
  holding several invoices is cut by invoice number and each is read; net = gross when no net weight is printed
  (WORKFLOW 3.4, warning); a priced line without a price is left out when the rest makes the total; the NC key
  "A" comes from the priced lines + footer legend when the model misses it; "1100 Craiova" (postcode first) is
  Craiova; a product-name suffix read as unit ("CELESTE/FL") counts as pieces
- **Changed:** `shipments/invoiceGoods.ts`, `extraction.ts`, `extract.ts` (`splitInvoices`), `textFallbacks.ts`
  (`invoiceNcKey`), `declaration.ts` (`splitAddress`, `isCommonUnit`), `shipments.service.ts` (removing a PDF
  removes its extra invoices), tests. No route, table or type change
- **Others must do:** nothing (the office makes one shipment per delivery address, as before)
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · First APK test: CMR row weights, kg quantities, "Borș II"
- **Done:** the driver's French test papers (TEST-INV-26-01 + TEST-CMR-26-01, PDFs from the phone) left 5 fields
  empty although the model read them right. Now: each invoice line takes its gross weight from the CMR row with the
  same NC code (else the same description), so a CMR that prints box 11 per row fills every row; a line in kg with
  no quantity ("7 kg" read as net 7) gets quantity = net weight; a Roman "II" in a border name counts as 2
  ("Borș II" = 38 Borș 2 - A3, "Nădlac II" = 37). The carrier CUI error stays: RO90020001 in the test CMR has a
  wrong check digit (a valid fictive one is 90020003)
- **Changed:** `shipments/invoiceGoods.ts` (new optional `cmrLines` argument), `extraction.ts`, `borderCrossing.ts`, tests.
  No route, table or type change
- **Others must do:** nothing (test papers: use a CUI with a valid check digit)
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Office menu: Drivers section, parcel and truck icons
- **Done:** the office menu reads Shipments · Drivers · Settings. Shipments has a taped parcel box icon, Drivers a
  moving truck (both drawn in `web/components/NavIcons.tsx` on Ionicons' grid and stroke). The new Drivers screen
  holds everything Settings had for drivers: the list (edit name and plate, new login code, delete), Add driver
  (POST /drivers) and the one-time code box; the list is always open now. Settings keeps account, server, language
  and theme only. Checked in the browser, EN and RO
- **Changed:** shared `navigation/types.ts` (`Drivers` tab, `DriversStackParamList`, `DriversProps`) and
  `navigation/RootNavigator.tsx`; `web/components/DriversCard.tsx` became `web/screens/DriversScreen.tsx`;
  `tabs.drivers` in `web/i18n/strings.ts`. No route or table change
- **Others must do:** Dávid: drivers are under the Drivers menu item now, not Settings
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · CMR number from any CMR, PDF or photo
- **Done:** code now finds the CMR's own number in any CMR layout: "Nr.", "No.", "N°", "Nummer", "CMR 0091544",
  by a title in DE/EN/FR/RO/PL/IT/ES/HU/NL/CZ/SE, or the only number on the paper. It skips numbers of other things
  (box 6 and 10, plates, invoice, delivery note, phone, VAT). Works on PDF text and now also on a photo's OCR text.
  Used only when the model left the number empty or took the delivery note's. A CMR still without a number gets a
  warning on Review ("No CMR number: enter the number printed at the top of the CMR"); it goes away once entered.
  Checked with the local model: case 02 CMR PDF and photo give 0091544, the Fliesen Weber photo CMR-26-90812
- **Changed:** `shipments/textFallbacks.ts` (`cmrNumber`, `fillCmrNumber`), `photoOcr.ts`, `shipments.checks.ts`, tests.
  No route, table or type change
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · One document for the AI: usage, accuracy history, Qwen vs Ministral
- **Done:** `docs/AI-MODEL.md` gathers every logged accuracy run (86% baseline → 649/662 Ministral, 634/636
  Qwen), what improved the scores, Qwen 3.5 9B vs Ministral 3B (3.0 vs 6.5 GB, ~3x faster, 98% vs 99.7%) and
  why we run Ministral; linked from the README. `docs/PITCH.md` accuracy line now quotes Ministral 3B
  (649/662, 98%) and why, with Qwen's 99.7% as the bigger option
- **Changed:** docs only (`docs/AI-MODEL.md`, `docs/PITCH.md`, README docs table)
- **Others must do:** Krisztian: the slides (not in the repo) still say Qwen 99.7%; match PITCH.md
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Case 02 checked on the Review screen; CMR number from the CMR's title
- **Done:** case 02 (invoice PDF, CMR PDF, e-mail) read with the local model and opened on the Review screen: no plate
  error (truck BH00TST, trailer BH01TST), goods "RULMENTI CU BILE 6205-2RS 25X52X15" and "SURUBURI SI BULOANE DIN 933",
  640 kg shared by net weight, 11,960 lei. Only "pick a driver" and the two usual warnings remain. One miss found: the
  model left the CMR number empty (no warning). Code now takes the CMR's own number from its title ("CMR ... Nr. 0091544")
  when the model leaves it empty or took the delivery note's; the Review shows CMR no. 0091544 with an ok note
- **Changed:** `shipments/textFallbacks.ts` (CMR PDF branch of `fillFromText`), test. No route, table or type change
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Broken plates give way; CMR number taken from the delivery note is flagged
- **Done:** a plate that is not a plate (both in one field, garbled: case 02's CMR gave trailer "TSTBH00/TSTBE01" and,
  on the photo, truck "BH 00 TST / BE 01 TST") no longer beats a valid one from another paper: case 02 now gets truck
  BH00TST and trailer BH01TST from the e-mail. With no valid plate anywhere, the broken one stays and its error shows.
  New warnings: the CMR and the e-mail name different trailers; the CMR's number is the delivery note's
  (Lieferschein LS-2026-5521, also when a photo misreads it as "LS-2026-SS2L"). A prompt hint for the CMR number was
  tried and dropped: no gain (the model read 0091544 in every run), and its trailer sentence cost the demo CMR photo
  its truck plate in 2 of 3 runs
- **Changed:** `shipments/extraction.ts` (plate choice, trailer warning), `extract.ts` (keeps each paper's text),
  `textFallbacks.ts` (`deliveryNoteNumber`), tests. No route, table or type change
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · AI Playground removed
- **Done:** the template's AI Playground (Settings → "Developer tools") is gone from the office app; the `/ai` routes and `services/ai.ts` stay
- **Changed:** removed `screens/AiPlaygroundScreen.tsx`; shared `navigation/RootNavigator.tsx` and `navigation/types.ts` (route `AiPlayground` gone), `SettingsScreen.tsx`, web strings
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Romanian goods names from the NC code, not the model
- **Done:** the declaration's goods name (`denumireMarfa`) is now made by code: the Romanian name of the row's NC code
  (hand-picked table of ~150 headings, longest prefix wins) + the sizes and standards printed on the invoice line.
  Case 02 from its PDF, no model: "RULMENTI CU BILE 6205-2RS 25X52X15" and "SURUBURI SI BULOANE DIN 933" (was the
  German text). Cases 03-06 names checked too (e.g. "PROFILE DIN OTEL FORMATE LA RECE C100"). The model's `nameRo` is
  gone from the prompt, the output schema and the eval (ministral-3-3b called bearings "Rulote de roluri"); the prompt
  now asks for the description as printed, with its sizes. A code not in the table keeps the invoice's text
  with a warning to write the Romanian name, so no wrong Romanian looks finished. Works for photos and PDFs alike
- **Changed:** new `shipments/ncNames.ts`; `invoiceGoods.ts` (name step, new notes "Goods names in Romanian from the NC
  code and the sizes on the invoice: check them" / "No Romanian name known for NC …"); `ai/tasks/shipmentExtract.ts`
  and `extraction.ts` (`nameRo` removed), `drivers.service.ts`, `eval/extract/case-02.json` + `cases.json`; tests
- **Others must do:** nothing (the three goods-name items in HANDOFFS ticked)
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Driver app: trip notifications, reminder taps, Romanian errors
- **Done:** the phone notifies when the office changes a trip: UIT received, no UIT needed, truck change approved or
  refused, trip closed (from the 3 s check, so while the app is open or briefly in the background; asked for the
  permission at the first check, not at the UIT moment). Tapping any notification, expiry reminders included, opens that
  trip. Server errors are said by the app in the driver's language, by error code; the no-UIT reason too ("420 kg, sub
  ambele praguri (500 kg și 10.000 lei)"). Proofread the Romanian texts (8 fixes, e.g. "expiră diseară"). Checked:
  6 new logic tests, the Romanian login error in the browser; notifications themselves only show on a phone (not tested)
- **Changed:** `drivers.service.ts` (`DriverTrip.declarationNeeded.grossKg`, weight only: still no prices),
  shared `frontend/src/types.ts`, shared `navigation/RootNavigator.tsx` (ref + tap hook on the driver side);
  new `app/services/tripUpdates.ts`, `notificationTaps.ts`, `app/i18n/driverErrors.ts`
- **Others must do:** Aron: try the notifications on the phone in the next APK (HANDOFFS)
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Remove a shipment in any status
- **Done:** the shipment screen (on the road, delivered, closed, no UIT) has "Remove shipment" at the bottom, with
  a confirm, then back to Inbox. While a UIT is still running the confirm says it stays valid at ANAF (cancel it
  there) and the trip leaves the driver's phone. `DELETE /shipments/:id` now accepts every status (was draft /
  in review only); its papers go with it. Checked in the browser: the confirm shows on a declared shipment
- **Changed:** `shipments.service.ts` (`deleteDraft` → `removeShipment`), `shipments.routes.ts`,
  `tests/deleteDraft.test.ts`, `web/screens/ShipmentDetailScreen.tsx`, `web/i18n/strings.ts` (EN + RO)
- **Others must do:** Dávid: pull before editing ShipmentDetail
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Roby's OCR features wired together
- **Done:** Roby's invoice-photo OCR now runs in full, and code uses what it finds, not only the model.
  `scripts/ocr/ocr.ps1` gained `-MinimumLongEdge` (default 2200 = as before), so the three invoice passes
  (normal, enlarged, inverted headers) run; the repo copy had only one. The invoice column reader knows
  "Value / Value lei / Wert" columns, and a "9,800"-style amount stays unresolved instead of becoming 9.8.
  After the model reads an invoice photo, `applyPhotoOcr` (photoOcr.ts) fills empty NC codes and line
  weights from the OCR table, empties a value the two read differently (warning), and fills supplier VAT /
  total weight from the transcript as for a PDF. CMR box 11 logic moved there unchanged.
  `npm run ai:accuracy` now sends photos through the same OCR and checks (prints "photo OCR on/off").
  Demo photos: 35/35 with OCR on and off (ministral-3-3b), so no gain shows on them yet
- **Changed:** `backend/scripts/ocr/ocr.ps1`, `shipments/photoOcr.ts`, `extract.ts`, `invoiceColumns.ts`,
  `eval/extract/run.ts`, tests. No route, table or type change
- **Others must do:** Roby: if your own `ocr.ps1` differs from the repo copy, merge it into the repo one
- **Next:** the real-model run on the demo laptop, with a real phone photo of an invoice
- **Blocked by:** nothing

### 2026-12-06 · Gross total shared across goods rows by net weight (team rule)
- **Done:** when the papers give only a total gross weight and there are several goods rows, what is left of the
  total is shared out by each row's net weight, to the cent, the last row taking the rounding (case 02: 640 kg →
  55.84 + 584.16). Warning: "shared across the rows by net weight: check it against the CMR". A row without a net
  weight, or a total below the net weights → the operator enters them. The CMR's total is used when the invoice
  prints none. Checked with the model: case 02 invoice now 19 right, 0 wrong (both gross weights right)
- **Changed:** `modules/shipments/invoiceGoods.ts` (optional `cmrGrossKg`), `extraction.ts` (passes the CMR total),
  `tests/invoiceGoods.test.ts`, `eval/extract/case-02.json` (expected gross per row), `docs/etransport/WORKFLOW.md`
  + `.hu.md` (rule 3.4), `docs/GAPS.md`
- **Others must do:** Roby: pull; this replaces "operator enters every row's gross weight" from bae1a3e (Dominik's
  decision as captain). Shipments read before this keep their empty weights: read the papers again or type them
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Driver's truck plate at registration; Send papers like the office's Capture
- **Done:** the office can give a driver their usual truck when adding them, or later with Edit (optional; stored in
  ANAF's form, "cj 77 tst" → CJ77TST). The phone fills it in on Send papers; with none, the last trip's plate as
  before, and the driver can still change it. Phone Send papers now looks like the office's Capture: one card per
  paper (preview, name, "Not added yet" / "N pages"), Aviz behind "Add an aviz (optional)". Checked in the browser:
  added a driver with a plate in Settings, logged in on the phone view, the plate was filled in (test driver deleted)
- **Changed:** shared `backend/src/db/schema.ts` (`drivers.plate`, added to old databases at start) and
  `frontend/src/types.ts` (`Driver.plate`); `POST /drivers` and `PATCH /drivers/:id` take an optional `plate`
  (left out on PATCH = unchanged, null or empty = none); `GET /drivers`, `/drivers/login`, `/drivers/me` return it.
  Office: `AddDriverForm`, `DriversCard` (plate field, "Truck X" in the list; Edit / Save no longer say "name").
  Phone: `SendPapersScreen`, `MyTripsScreen`, `DriverContext`
- **Others must do:** pull and restart the backend (the column is added by itself). Dávid, Aron: see your HANDOFFS
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Accuracy run: carrier CUI scored with or without RO
- **Done:** full `npm run ai:accuracy` on LM Studio (ministral-3-3b), 26 samples. Dominik's run: **649/662 right
  (98%), 7 empty, 6 wrong**; an earlier run gave 650/662 (the local model varies run to run). Demo invoice photo
  23/23 and demo CMR photo 12/12. Two of the wrong were only the carrier CUI written with or without "RO" (the
  cases write it both ways); the scoring now takes it either way, so the same run counts 651/662.
- **Misses that matter** (in Roby's HANDOFFS): real invoice **26118459 (Craiova, 7 lines) makes 3 declaration rows
  instead of 1** (quantity 27 instead of 46, gross 640 kg empty); **ML-IT-404 invents a gross weight** (2009, expected
  empty); the real e-mail puts both plates in one field ("CJ 87 PTP / CJ 89 PTP"). Small, left empty for review:
  case 02 Romanian goods names (3), M26-303 supplier country, ML-RO-402 supplier VAT number, ML-NL-407 unit
- **Changed:** `eval/extract/score.ts`, `tests/extractScore.test.ts`
- **Others must do:** Roby: the three misses that matter, the Craiova grouping first if it is in the demo
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Roby's photo OCR script in the repo
- **Done:** Roby's `ocr.ps1` (Windows OCR) was only on his PC, so photo OCR was off for everyone else. It is now in
  `backend/scripts/ocr` (with `ocr.cmd` and a README). Checked here: the German CMR (case 02) reads box 11 = 640 kg
  with the default language (en-US); the Hungarian OCR pack misses it, so leave `PHOTO_OCR_LANGUAGE` empty
- **Changed:** `backend/scripts/ocr/*` (new), `backend/.env.example` (`PHOTO_OCR_SCRIPT=scripts/ocr/ocr.ps1`)
- **Others must do:** whoever runs the backend on Windows: add `PHOTO_OCR_SCRIPT=scripts/ocr/ocr.ps1` to `backend/.env`
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Round RO/EN switch on Android
- **Done:** the selected RO/EN pill showed as a square on Android (radius 999 on a small view). The pill now has a
  fixed height with a radius of half of it. Checked round in the browser at phone width; not yet on a phone
- **Changed:** `i18n/LanguageContext.tsx` (`LanguageSwitch` styles)
- **Others must do:** Aron: in your next APK build, check the switch on the phone
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Review: problems first, the rest short
- **Done:** Review now opens with the UIT tag, the counts and Approve (with what still blocks it). Under it,
  "To fix or check" lists one input per field with an error or warning (errors first), so the operator fixes it
  right there; a fixed field drops out of the list. A missing plate or driver is listed too. Notes on all goods
  follow, with a link to the paper. Everything else shows as short read-only lines (Partner, Transport, Route,
  Goods, Documents), each with Edit for the full form; the transport e-mail moved into Documents → Edit.
  Checked in the browser on both case-02 shipments: fixing the carrier CUI removed it from the list
- **Changed:** `web/screens/ReviewScreen.tsx`, new `web/components/SummaryRows.tsx`, `web/components/CheckSummary.tsx`
  (takes children), `web/i18n/strings.ts` (EN + RO)
- **Others must do:** Dávid: pull before editing the Review screen
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Remove shipment on Review
- **Done:** Review has a "Remove shipment" button (confirm, "cannot be undone"), then back to Inbox. Shown only
  while the shipment can still be removed. `DELETE /shipments/:id` now accepts `draft` and `needs_review`;
  approved or sent shipments still answer 409 `WRONG_STATUS`
- **Changed:** `shipments.service.ts` (`deleteDraft`), `web/screens/ReviewScreen.tsx`, `web/i18n/strings.ts`
  (RO + EN), `tests/deleteDraft.test.ts`
- **Others must do:** nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · APK ready to build
- **Done:** a built APK would have refused `http://<IP>:3000` (Android blocks plain http outside debug): fixed with
  `expo-build-properties` (`usesCleartextTraffic`), checked in a throwaway prebuild's AndroidManifest. New
  `frontend/eas.json` profile `preview` builds an installable `.apk`
- **Changed:** `frontend/app.config.ts` (plugin), `frontend/eas.json`, package `expo-build-properties`
- **Others must do:** Aron: build it (HANDOFFS)
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Phone papers = office papers
- **Done:** Send papers on the phone now offers what the office's Capture does: invoice, CMR, aviz in that order,
  several pages per paper, each page a photo (camera / gallery) or a **PDF file**. The route takes a PDF too; a scan
  PDF (no text) is refused with 422 `PHOTO_UNREADABLE` "take a photo instead". The transport e-mail stays office-only
  (the driver does not get it). Checked in the browser: photo + PDF invoice + CMR → office got 3 pages, audit lines
- **Changed:** `POST /drivers/:driverId/trips/:tripId/documents` body: `imageBase64` **or** `pdfBase64` (exactly one);
  `shipments.schema.ts` exports `pdfBase64Schema`. Phone: `SendPapersScreen`, `driver.ts` (`sendTripPage`, was
  `sendTripPhoto`), new `app/services/pickPdf.ts`; new packages `expo-document-picker`, `expo-file-system`
- **Others must do:** Aron: `npm install`, rebuild the APK (new native module). Dávid: nothing
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Office header like a desktop app
- **Done:** the office header now holds the menu (Shipments, Settings), our company ("DEMO INDUSTRIE SRL · CUI
  90000650"), RO | EN and the signed-in user's initial; the phone-style tab bar at the bottom is gone. Settings
  has the same header; the back arrow shows only with a screen behind in that section. Narrow window: company
  and menu labels hide. Checked in the browser, no errors
- **Changed (shared):** new route `GET /company` (office) → `{name, cui}`; `navigation/RootNavigator.tsx`
  (`officeHeader`, tab bar hidden), new `web/components/OfficeHeader.tsx`, web strings `header.*` (EN + RO),
  `InboxScreen` no longer sets `headerRight`
- **Others must do:** Dávid: pull before touching the header or the Inbox
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Back arrow in the office header
- **Done:** every office screen with a screen behind it shows a back arrow left of the CargoPass wordmark
  (the wordmark had taken the arrow's place); the Inbox has none. Checked: Capture → back → Inbox, shipment → back
- **Changed (shared):** `navigation/RootNavigator.tsx` (office `headerLeft`); new `web/components/BackButton.tsx`;
  web string `common.back` (EN + RO)
- **Others must do:** Dávid: pull before touching the header
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Driver login: name kept in step
- **Done:** at start the phone asks `GET /drivers/me`: a name the office changed shows at once, a refused token
  (new code, driver deleted) goes straight to Log in, offline keeps the saved driver. The driver token is read
  from secure storage once, not on every 3 s poll. Checked in the browser: rename → new name, delete → Log in
- **Changed:** `app/services/DriverContext.tsx`, `app/services/driver.ts` (`fetchMe`), `services/tokenStorage.ts`
- **Others must do:** Aron: in your next APK build
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Drivers log in with a code, no names on the phone
- **Done:** the office adds a driver and gets a login code once (`K7QM-4TXP`, yellow box, "Done, I gave it");
  the phone opens on one code field, never a list of names, and shows only that driver's trips. Every
  `/drivers/:driverId/*` route needs that driver's token (none → 401, another driver → 403). **New code** in
  Settings logs the old phone out. Codes stored only as an HMAC with `DATA_KEY`; login rate-limited.
  `npm run seed -- --driver "Name"` prints the code. Clicked through in the browser (office + `?pane=driver`):
  wrong code refused, right code in, reload stays in, New code drops the phone to Log in. 312/312 backend tests
- **Changed (shared):** `db/schema.ts` (`drivers.code_hash`, new `driver_sessions`; an old database gains the
  column on start). Routes: `POST /drivers/login`, `GET /drivers/me`, `POST /drivers/logout`,
  `POST /drivers/:driverId/code`; `POST /drivers` answers `code`; `GET /drivers` office-only. `frontend/src/types.ts`
  (`Driver.hasCode`, `DriverWithCode`), `navigation/*` (DriverPicker → DriverLogin), `services/apiClient.ts`
  (`bearer` option), `services/tokenStorage.ts` (driver token)
- **Others must do:** Aron: rebuild the APK. Roby: restart the shared backend, press New code for drivers already
  there. Dávid: pull before touching Settings / Review (HANDOFFS)
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · CargoPass look: plates, route, pass, stamps
- **Done:** product-specific touches instead of a template look, both apps, light + dark, checked in the browser:
  EU number plates (blue band, stars, RO), the route as border barrier → lane → town, the UIT as a yellow pass with
  notches and a tear line (office: QR on the stub), rubber stamps for "Valid · ANAF schema v2 + business rules" and
  "Closed · Confirmed to ANAF", CargoPass wordmark (a small yellow pass) top left; office headings in Overpass
- **Changed (shared):** `theme/tokens.ts` (`plateColors`, `roadColors`, web `fontFamily.semibold` = Overpass), new
  `components/Plate.tsx`, `RouteLine.tsx`, `Stamp.tsx`. Dávid's `HomeButton`, Declaration, ShipmentDetail, Inbox;
  Aron's MyTrips, TripDetail; strings (EN + RO)
- **Others must do:** Dávid, Aron: pull before touching these screens (HANDOFFS); Aron: rebuild the APK
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · Demo rehearsed in the browser
- **Done:** the full pitch path on case 02 (Stuttgart → Oradea) clicked through in the office web + driver pane, with a
  stand-in for LM Studio: add driver → upload → Read → 4 fields typed → Approve → valid XML → Send → UIT + QR on
  the phone by itself → Delivered → confirm → closed, audit log complete, no browser errors. Step-by-step script
  with values to type and what to do when something fails: `docs/REHEARSAL.md`. The phone now names the client
  **DEMO INDUSTRIE SRL** (the buyer on the demo papers, CUI 90000650), was BuildCo SRL
- **Changed:** `modules/shipments/declaration.ts` (`COMPANY_NAME`), new `docs/REHEARSAL.md`
- **Others must do:** everyone: run `REHEARSAL.md` once on the demo laptop + phone. Roby, Krisztian: HANDOFFS
- **Next:** the real-model run on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 · CargoPass, demo fixes
- **Done:** the app is called **CargoPass** (Android label, browser tab, presentation page, pitch). Read documents
  reads an exact copy of a page once, with the warning "Paper 2 is the same file as paper 1" (no doubled goods).
  `backend/credentials.txt` out of git. 311/311 tests
- **Changed (shared):** `frontend/src/config/project.ts` (`displayName`, `tagline`; slug / appId / storage keys
  unchanged). `modules/shipments/extract.ts`, `.gitignore`, `frontend/public/presentation.html`, `PITCH.md`
- **Others must do:** Aron: rebuild the APK to show the new name. Roby: pull and restart the shared backend
- **Next:** dress rehearsal on the demo laptop (`DEMO-CHECKLIST.md` §2)
- **Blocked by:** making the repo private (GitHub settings) for Robi's real invoices

### 2026-12-06 · Demo audit
- **Done:** whole demo path checked on a clean database (backend + office web + driver pane in Chromium): all MUST
  items work except Read documents with the model, which this container cannot run. 310/310 tests, both typechecks
  pass. What is left before the demo, with owners: `docs/DEMO-CHECKLIST.md` §2
- **Changed:** new `docs/DEMO-CHECKLIST.md`; no code
- **Others must do:** everyone: read `DEMO-CHECKLIST.md` §2, your row. Team: pick the app name
- **Next:** same-page-twice fix, credentials file, repo visibility
- **Blocked by:** nothing

### 2026-12-06 · Home button in the office header
- **Done:** "Home" text button (house icon, RO "Acasă") top left on every office screen: on the Inbox it brings back
  "Needs you", elsewhere it goes back to the Inbox (on web it takes the back arrow's place). Checked in the browser
- **Changed (shared):** `navigation/RootNavigator.tsx` (operator stack `headerLeft`). Dávid's files: new `web/components/HomeButton.tsx`,
  `InboxScreen.tsx`, `web/i18n/strings.ts` (`common.home`)
- **Others must do:** Dávid: pull before touching the header or the Inbox
- **Next:** second full run, then the declaration
- **Blocked by:** nothing

### 2026-12-06 · Fuller office Inbox
- **Done:** Inbox shows five count tiles (Need you, On the road, No UIT needed, Closed, Drafts; a tap switches tab),
  columns start open, a hint line under each column, dashed "Nothing here" boxes in empty columns. RO + EN. Checked in the browser
- **Changed:** Dávid's files: `web/screens/InboxScreen.tsx`, `web/i18n/strings.ts` (`inbox.columnHint`, `inbox.stat`)
- **Others must do:** Dávid: pull before touching the Inbox
- **Next:** second full run, then the declaration
- **Blocked by:** nothing

### 2026-12-06 01:20 · Faster Read documents
- **Done:** the papers and the e-mail are sent to the model at the same time (`Promise.all`, results kept in paper
  order): with LM Studio's parallel predictions the wait is about the slowest paper, not the sum. The reading
  screen counts the seconds. LM Studio speed settings in `docs/LOCAL-AI.md` §6b. Test: `extractInputs.test.ts` "reading speed"
- **Changed:** `modules/shipments/extract.ts`; Dávid's `CaptureScreen` + string `readingFor`
- **Others must do:** whoever runs the shared model: GPU offload all layers, Max Concurrent Predictions ≥ 3
- **Next:** time a full read on the demo laptop
- **Blocked by:** nothing

### 2026-12-06 01:00 · No empty drafts
- **Done:** "New shipment" stores nothing. The draft is created at the first save (a paper chosen, the e-mail
  saved); opening Capture and leaving, refreshing, or cancelling the file picker leaves no draft. Checked in the
  browser (0, 0, 0 drafts; 1 after adding an invoice; Save draft keeps it). Builds on Dávid's `757f4fb`
- **Changed (shared):** `navigation/types.ts` (`Capture.shipmentId` optional). Dávid's `CaptureScreen`, `InboxScreen`, `TransportEmailBox`
- **Others must do:** Dávid: pull before touching Capture (HANDOFFS)
- **Next:** second full run, then the declaration
- **Blocked by:** nothing

### 2026-12-06 00:40 · Fewer false errors after reading (first full run)
- **Done:** first real run (Lumière PDF + e-mail, Qwen) read everything right but left 7 errors. Now:
  no unit printed + whole-number quantities → H87 (pieces) with a note; only a total weight → split across
  the rows by value (net = gross) with a note; nameRo rule keeps materials exact ("laiton" was read as ALUMINIU);
  the sample e-mail `eval/extract/email-lumiere.txt` uses ANAF's test CUI RO 90000669 (was a fake one failing the check digit).
  Main was red (6 tests, from `7f72534`): plate tests updated to "HUABC123", the lost "CMR names another truck" warning restored
- **Changed:** `invoiceGoods.ts`, `extraction.ts`, `ai/tasks/shipmentExtract.ts` (prompt line), `eval/extract/cases.json`, tests
- **Others must do:** Roby: re-run accuracy (prompt line changed) and run the tests before pushing
- **Next:** second full run, then the declaration
- **Blocked by:** nothing

### 2026-12-05 23:20 · Read documents waits 10 minutes
- **Done:** the browser waited only 3 min for Read documents; a PDF + the e-mail are two model calls of up to
  2-5 min each on a laptop, so it gave up while the server was still reading. Now 10 min (`MODEL_READ_TIMEOUT_MS`)
- **Changed:** `frontend/src/services/apiClient.ts` (shared by both apps; the driver photo upload waits the same)
- **Others must do:** nothing (pull and refresh)
- **Next:** first full run with Qwen on my laptop
- **Blocked by:** nothing

### 2026-12-05 23:00 · Clean office look, simpler Capture
- **Done:** office web: white page, blue buttons and soft blue highlights (blue kept on request), small corners, Inter font, plain-case buttons (driver app unchanged).
  Capture: one "Add photo or PDF" button, "Sent by: Office · Change" instead of 4 chips, delivery note behind a link.
  Checked in the browser at desktop and phone width; photo and PDF upload both work
- **Changed (shared):** `theme/tokens.ts` (Clean palette for the office web, `radius` and `fontFamily` per look,
  new `buttonText`), new `theme/look.ts`, `ThemeContext.tsx`, `AppButton.tsx`, `App.tsx` (loads Inter),
  `package.json` (`@expo-google-fonts/inter`). Dávid's files: `CaptureScreen`, `SourcePicker`, Inbox and viewer tab labels,
  new `pickFile.ts` (`pickPdf.ts` deleted), strings `addFile`, `addAviz`, `sentBy`, `change`
- **Others must do:** everyone: `npm install` in `frontend/` after pulling. Dávid: pull before touching those files
- **Next:** shared backend + LM Studio on my laptop
- **Blocked by:** nothing

### 2026-12-05 22:45 · No login page
- **Done:** the office web app opens straight away. Backend `OFFICE_LOGIN=off` (default): a request
  without a token acts as one office account (`u-office`, admin, nobody can log in as it). Frontend:
  `LoginScreen` deleted, Settings "Log out" removed, the app asks `GET /me` at start. Test: `officeLogin.test.ts`
- **Changed:** new env `OFFICE_LOGIN` (on/off), `ensureOfficeUser()` in `users.repo.ts`, `authGuard.ts`,
  `frontend/src/navigation/*` (Auth stack gone), `AuthContext.tsx`, `services/auth.ts`, web strings (login block, logOut)
- **Others must do:** Dávid: pull before touching Settings/RootNavigator. Everyone: no password needed any more
- **Next:** shared backend on my laptop with LM Studio
- **Blocked by:** nothing

### 2026-12-05 22:00 · No mock data in the app
- **Done** (`dc95833`, team decision: backend + Roby's LM Studio + frontend tied together for real):
  - the backend no longer inserts the 8 demo shipments or the 2 demo drivers; it starts empty. A
    database from before loses those demo rows once on start (a driver with a real shipment is kept)
  - `AI_PROVIDER=mock` is gone: Read documents needs the model. Tests have their own test AI
    (`tests/mockAi.ts`) and test data (`tests/fixtures.ts`); AI tasks no longer carry a `mock`
  - new `POST /drivers { name }` (operator, admin) and `npm run seed -- --driver "Name"`
  - frontend: "Use demo document" buttons and their pictures removed (the pictures moved to the
    accuracy samples), Settings "Reset demo data" removed, `mockSeed.ts` → `web/logic/inbox.fixtures.ts` (tests only)
- **Changed:** routes (+`POST /drivers`); shared files: `frontend/src/types.ts` (`AiProviderName` without
  `mock`), `AGENTS.md` (AI task rule: no `mock`), `CaptureScreen`, `SettingsScreen`, `strings.ts`;
  `AiTask.mock` and `ModelRequest.mock` removed (`ModelRequest` has `taskId`, `input`).
- **Others must do:** everyone: after pulling, `backend/.env` must have a real model
  (`AI_PROVIDER=openai-compatible`, `AI_MODEL`), or the backend refuses to start; add drivers with the
  seed command. Dávid: a small "Add driver" form (`POST /drivers`, FRONTEND-CHANGES §8). Roby: an AI
  task's offline answer now goes in `tests/mockAi.ts`.
- **Next:** Roby's LM Studio on the shared backend.
- **Blocked by:** nothing.

### 2026-12-05 21:30 · Supplier read as the Romanian buyer: fixed by code
- **Qwen3.5 9B, before the text fills:** 626/636 (98%) on all 23 samples. Left: 5 total weights (now
  filled by code), HU / PL `netKg` = the kg quantity, SE units empty, 26118447 supplier =
  "BLACHERE ILLUMINATION ROMANIA".
- **Done:** on an invoice whose supplier looks Romanian (name says România, RO VAT number, or = the
  buyer) and whose text has one foreign EU VAT number, code sets that VAT number and the company
  named like the read name with a foreign legal form ("Blachere Illumination SAS"); note on
  `partner.name`. All 4 real invoices: right. A Romanian supplier is left alone. 1 new test.
- **Changed:** `textFallbacks.ts`; accuracy test: a list may hold `null` (`[null, 625.5]`); HU-401 and
  PL-405 accept the kg quantity in `netKg` (Roby's cases: the line is in kg, so it is the net weight).
- **Others must do:** Roby: re-run Ministral and Qwen. Dávid: nothing (FRONTEND-CHANGES §7).
- **Next:** Qwen re-run; expected about 634/636 (only the SE units by chance).
- **Blocked by:** nothing.

### 2026-12-05 21:00 · Code fills what the model leaves empty
- **Roby's run, Ministral 3B, before this:** 617/636 (97%) on all 23 samples; the 4 real invoices all
  right. Left: total weight empty on 7 multilingual invoices, supplier VAT empty (ES, NL, PT), real
  e-mail carrier / trailer / date empty (4, varies run to run), 3 NC codes empty, 1 HU `netKg`.
- **Done** (`7dd3961`, `72910dc`, 3 new tests): `shipments/textFallbacks.ts`. After the model, code
  fills an empty field when the text says it plainly and once (each fill = ok note "… found in … text: check it"):
  - total weight in 12 languages (`Peso bruto`, `Bruttó tömeg`, `Hrubá hmotnost`…)
  - supplier VAT + country: the one foreign EU VAT number in the PDF, also in groups (`FR 94 343 829 784`); not an IBAN, not the RO buyer
  - e-mail: truck + trailer plate (`Auto : CJ 87 PTP / CJ 89 PTP`, `remorcă:`), carrier VAT + name, transport date
  - code alone, no model, on all 21 text samples: every fill right, none wrong. Expected on Roby's run: ~632/636
- **Changed:** `extract.ts` uses it (replaces the weight-only fill); new check fields `transport.trailerPlate`,
  `transport.carrierCode`, `transport.carrierName`. The accuracy test now scores what the app delivers
  (model + code); older scores are the model alone.
- **Others must do:** Roby: re-run Ministral and Qwen. Dávid: nothing to code (FRONTEND-CHANGES §7).
- **Next:** a supplier read as the RO buyer (Qwen, Blachère) is wrong, not empty: code could take the
  foreign VAT number and its company instead. Not built yet.
- **Blocked by:** nothing.

### 2026-12-05 19:45 · Prompt check with Roby's lines
- **Done:** Roby's prompt (`b1c5ca1`) and the buyer line fit together; four lines generalized so other
  suppliers are covered too: services (not only workshop preparation), delivery-address names in
  FR / DE / RO / EN, the vehicle line (Auto, Camion, LKW, Truck), one duplicate value line removed.
- **Changed:** `ai/tasks/shipmentExtract.ts` prompt text only.
- **Others must do:** Roby: re-run with Qwen and Ministral; the wording keeps your rules.
- **Next:** Qwen re-run results.
- **Blocked by:** nothing.

### 2026-12-05 19:30 · Fixes from the Qwen run on the real case
- **Qwen3.5 9B (thinking off), before these fixes:** 146/163 (90%) on all 9 samples; made-up 4 almost
  perfect; real invoices: supplier = the Romanian buyer (3/3), full legend code instead of the key
  (right code), total weight missed twice, 26118459 failed (context length; set 30000 in LM Studio).
- **Done** (`e285c17`, 8 new tests):
  - new reading field `buyer {name, taxId}`: a supplier equal to the buyer is a warning
  - a supplier VAT number in the wrong format for its country (a SIRET, `RO…XX`) is not used, with a warning
  - general-terms pages (terms heading, no amount) are not sent: the real invoices shrink to a third–half
  - the total weight is found in the PDF text ("Poids total : 126,00 Kg") when the model missed it (ok note)
  - the accuracy test accepts the key or its legend code (`["A", "9405423990"]`)
- **Changed:** AI task output (`buyer`, optional); new check fields `partner.taxId`, `partner.name`.
- **Others must do:** Roby: re-run `npm run ai:accuracy`; Dávid: nothing to code (FRONTEND-CHANGES §6).
- **Next:** re-run with Qwen.
- **Blocked by:** nothing.

### 2026-12-05 18:30 · Real papers as a test set
- **Done:** Robi's case (4 invoices split one per file, the request e-mail) in
  `backend/eval/extract/real/` with an answer key of 156 checks, checked against the two ANAF
  notifications; `npm run ai:accuracy -- --real`. Team decision: committed until the demo.
- **Changed:** `eval/extract/run.ts`, WORKFLOW.md / .hu.md privacy line (exception).
- **Others must do:** Roby: run `-- --real` with your model; remove `real/` before the demo (GAPS).
- **Next:** Qwen3.5 9B results.
- **Blocked by:** nothing.

### 2026-12-05 17:50 · Accuracy test on your own papers
- **Done:** `npm run ai:accuracy` also reads `backend/eval/extract/local/cases.json` (gitignored: real
  papers stay on the laptop); `-- --local` runs only those. Format: `backend/eval/extract/README.md`.
- **Changed:** `.gitignore` (shared, one line), `eval/extract/run.ts`.
- **Others must do:** Roby: real samples go in `local/`, never in `cases.json`.
- **Next:** run it with a Qwen model in LM Studio.
- **Blocked by:** nothing.

### 2026-12-05 17:30 · Extractor fixes from Roby's accuracy run
- **Done** (`ae1c76b`, 11 tests in `readingChecks.test.ts`):
  - PDF text keeps the table: one line per printed line, ` | ` between columns
    (`A | 40 | 27,608 | 1 104,32`); the prompt says so.
  - A legend entry copied onto a line (`A -> 9405114090`) is used only when the legend agrees;
    otherwise a warning.
  - New reading field `goods[].unitPrice`: quantity × unit price must match the line value, else a
    warning.
  - A line with no currency read is never taken as lei: its value stays empty, with a warning.
  - Every BNR conversion is now a warning showing currency, rate and date.
  - An empty supplier country is filled from the VAT prefix (ok note); a different country is a warning.
  - The prompt asks for the key alone on the line and for plates in full.
- **Changed:** AI task output (`unitPrice`, optional); `vatCountry` in `extraction.ts`; new check
  field `partner.country` from reading; `eval/extract/cases.json` has 3 more checks (72:
  `goods.0/2.unitPrice`, `@supplierCountry`). No route or table changes.
- **Others must do:** Roby: re-run `npm run ai:accuracy` 3× (scores are now out of 72, not 69);
  Dávid: the conversion note is now a warning (nothing to code).
- **Next:** help with the demo.
- **Blocked by:** nothing.

### 2026-12-05 16:15 · Open asks from Aron and Dávid
- **Done:** Delivered answers 409 `TRUCK_CHANGE_PENDING` while a truck change waits (`0fd4c79`); new
  `DELETE /shipments/:id/documents/:documentId` removes a wrong page and its file, draft / review
  only (`b35796e`); the goods note has no AI wording (`6db39cc`). No `mobile/` paths left in backend/ docs.
- **Changed:** new route + new 409 code (`docs/FRONTEND-CHANGES.md` §4); no table or type changes.
- **Others must do:** Dávid: "Remove page" button; Aron: show the 409 message if it ever arrives.
- **Next:** help with the demo.
- **Blocked by:** nothing.

### 2026-12-05 15:27 · Shared backend for the team
- **Done:** `docs/SHARED-BACKEND.md`: one backend on Dominik's laptop, same Wi-Fi, so everyone sees
  the same shipments (demo, joint tests). Steps for everyone (point the app at `http://<IP>:3000`),
  for Dominik (firewall, IP, keep awake) and for using Roby's LM Studio from it. No code change:
  the server already listens on all addresses.
- **Changed:** docs only.
- **Others must do:** everyone: read `docs/SHARED-BACKEND.md`; Roby: LM Studio "Serve on Local Network".
- **Next:** run it on the laptop and post the IP.
- **Blocked by:** nothing.

### 2026-12-05 14:58 · Extractor finished
- **Done:** Read documents now also reads **PDF invoices** (their text layer; a scanned PDF → warning
  "upload a photo") and the buyer's **transport e-mail** pasted by the operator (carrier, CUI, truck +
  **trailer** plate, date, border). Order CMR > e-mail > invoice; e-mail vs CMR truck / date → warning.
  The written border is mapped to ANAF's code (`Borș 2 (A3)` → 38; `Borș` alone = 2 or 38 → the operator
  picks; a pick is kept). Trailer → `nrRemorca1`. Each ANAF row gets a generic Romanian name (capitals,
  no diacritics). New `npm run ai:accuracy`: the configured model on fictitious samples, right / empty /
  wrong per field. 265 backend tests (`0cec0b1`).
- **Changed:** `POST /shipments/:id/documents` takes `pdfBase64`; new `POST /shipments/:id/request`;
  backend extras `Shipment.transportRequest`, `transport.trailerPlate`, field source `from: "request"`;
  new 409 `NO_TEXT`. AI task `shipment-extract`: text input, new output fields `nameRo`,
  `trailerPlate`, `borderCrossing`, at least 6000 output tokens (new `minMaxTokens` on tasks). New
  dependency `unpdf`. WORKFLOW.md §7 / .hu §6b updated.
- **Others must do:** Dávid: `docs/FRONTEND-CHANGES.md` §3 (PDF upload + viewer, e-mail box, trailer
  field). Roby: run `npm run ai:accuracy` on the local model, tune the prompt, log the numbers. Aron: nothing.
- **Next:** help with the demo; phase 2 of the extractor (several invoices) only if time allows.
- **Blocked by:** nothing.

### 2026-12-05 15:45 · Where papers and fields come from
- **Done:** every document records who handed it in (`buyer`, `supplier`, `carrier`, `office`,
  `driver_loading`, `driver_road`), who added it and when; every field records the paper or
  person that set it last (`fieldSources`): Read documents names the invoice / CMR it read, an
  edit marks only changed fields as the operator's, driver papers and truck changes mark the
  driver. Office uploads take an optional `source`. 217 tests (`9c381c1`).
- **Changed:** backend extras `ShipmentDocument.source/addedBy/addedAt`, `Shipment.fieldSources`;
  `POST /shipments/:id/documents` accepts `source`. BACKEND.md §2a: where each value comes from.
- **Others must do:** Dávid: `docs/FRONTEND-CHANGES.md` §2 (labels, upload picker, Review lines).
  Aron: nothing.
- **Next:** more items for the frontend file.
- **Blocked by:** nothing.

### 2026-12-05 15:00 · "No UIT needed" path + frontend change list
- **Done:** below 500 kg and 10,000 lei the backend never sends the declaration (submit 409
  `NOT_NEEDED`); once approved the trip is on the driver's phone with the reason, Delivered works
  without a UIT, and confirm closes it without an ANAF message. 214 tests (`b7b954e`).
  New `docs/FRONTEND-CHANGES.md`: backend changes the apps must follow, with a checklist per person.
- **Changed:** `DriverTrip.declarationNeeded` (mirror in shared `frontend/src/types.ts`, Aron);
  delivered accepts `ready` when no UIT is needed; new error code `NOT_NEEDED`.
- **Others must do:** Aron and Dávid: `docs/FRONTEND-CHANGES.md` §1.
- **Next:** more items from the team for that file.
- **Blocked by:** nothing.

### 2026-12-05 14:00 · Extract phase 1: real invoices, one per shipment
- **Done:** the reading now follows Robi's real case (`docs/etransport/WORKFLOW.md`, new §7): the
  model skips non-goods lines and copies NC keys + the footer legend; code looks the key up (never
  guesses), cuts 10 digits to 8, groups lines by NC code into ANAF rows, puts an invoice-only total
  weight on the single row, sets net = gross with a warning, and checks the lines against the
  invoice total (converted at the same BNR rate). Several photos of one invoice are its pages; a
  second invoice number is not used (warning). 212 tests (`5d88e80`).
- **Changed:** new `modules/shipments/invoiceGoods.ts`; AI output gains `totalValue` and `ncLegend`
  (shared: `ai/tasks/shipmentExtract.ts`); WORKFLOW.md / WORKFLOW.hu.md say what phase 1 covers.
- **Others must do:** Roby: test the task on his model with the real invoice (`HANDOFFS.md`).
  Dávid: goods are now grouped rows with new notes on Review (FYI).
- **Next:** phase 2 when phase 1 reads real invoices well (several invoices, split by address, PDF, e-mail text).
- **Blocked by:** a vision model run (Roby).

### 2026-12-05 09:50 · Driver app offline (UIT without internet)
- **Done:** the app already opened offline (saved driver, QR drawn on the phone); now the trip list
  is saved after every good load, and with no internet MyTrips / TripDetail show the saved copy
  with a "No internet · saved at 09:42" banner. Checked in the browser (`?pane=driver`) with the
  backend stopped: UIT code, QR and countdown all show. 4 new mobile tests (`2c81e00`).
- **Changed:** Aron's area (asked by the team): new `frontend/src/app/services/savedTrips.ts`,
  `loadMyTrips` in `app/services/driver.ts`, banner on MyTrips + TripDetail, "Not you?" forgets the copy.
  No backend or shared-file change.
- **Others must do:** Aron: pull before editing those screens (`HANDOFFS.md`).
- **Next:** demo support.
- **Blocked by:** nothing.

### 2026-12-05 09:00 · Driver papers (Dávid's design)
- **Done:** `POST /drivers/:driverId/shipments { plate }` starts a draft with the driver and truck;
  the photo route takes invoice / CMR / aviz on it; the driver sees it on their trips from `draft`
  on; the office reads it as usual and the photos are declared documents in the XML. Read documents:
  the CMR's plate wins over the one already set, with a warning naming the driver's. Max 5 papers
  waiting per driver. 207 tests (`cd82ad7`).
- **Changed:** new route; `GET /drivers/:id/trips` also lists the driver's own papers (`draft`,
  `needs_review`); backend extras `Shipment.fromDriver`, `ShipmentDocument.fromRoad`; invoice photos
  accepted on papers only.
- **Others must do:** Aron: "Send papers" screen (route ready). Dávid: Inbox card + labels (fields
  in `HANDOFFS.md`).
- **Next:** demo support.
- **Blocked by:** nothing.

### 2026-12-05 08:00 · ANAF lookup and BNR rates checked live
- **Done:** ran both live from a laptop. ANAF company lookup works as built (RO14399840 → DANTE
  INTERNATIONAL SA, active). BNR: `www.bnr.ro` now answers its old XML paths with the home page;
  the rates XML is on `curs.bnr.ro` → host switched, test pins it. 202 tests.
- **Changed:** nothing outside `modules/rates/bnrRates.ts` (+ comment in `companyLookup.ts`).
- **Others must do:** nothing. `EXCHANGE_RATES=bnr` and `COMPANY_LOOKUP=anaf` are safe for the demo.
- **Next:** demo support.
- **Blocked by:** nothing.

### 2026-12-05 07:00 · AI reading task + ANAF messages sent once
- **Done:** AI task `shipment-extract` (agreed with the team, Roby tunes it): one photo + its kind →
  the document's fields, strict JSON schema for LM Studio / Claude, null when unsure; `/extract`
  always uses it (`AI_PROVIDER=mock` = demo values; audit names the model). Confirmation and
  vehicle change are sent to ANAF once: a retry while ANAF is busy only polls the first upload.
  201 tests.
- **Changed:** new `ai/tasks/shipmentExtract.ts` + one line in shared `ai/tasks/index.ts`;
  `modules/shipments/anafMessage.ts`; `Shipment.anafPending` (backend extra); confirm / vehicle
  refactored onto it.
- **Others must do:** Roby: run and tune the task on the local model (`HANDOFFS.md`). Dávid: a 504
  `ANAF_BUSY` on confirm / vehicle can be retried safely.
- **Next:** live test of ANAF lookup + BNR; demo support.
- **Blocked by:** nothing.

### 2026-12-05 06:00 · All backend SHOULD items + Aron's and Dávid's asks
- **Done:** truck change end to end (driver `truck-change` → operator `POST /shipments/:id/vehicle`
  sends ANAF's `modifVehicul`, passes ANAF's rules; or `DELETE .../truck-change` refuses). Driver
  photos from the road (Aron's spec). BNR rates: EUR/HUF values become lei at the document date's
  rate on `/extract`, `GET /exchange-rates/:currency` for typed values. Submit refuses a shipment
  without a driver. Invoice vs CMR plate warning. "Today" is Romania's date everywhere
  (Aron's ask: a UIT made after midnight no longer starts "yesterday"). 193 tests.
- **Changed:** new `modules/shipments/vehicle.ts`, `modules/rates/`, driver routes; `DriverTrip`
  + `documentCount`, `truckChange`; documents + `byDriver`; `AppContext` + `rates`; env
  `EXCHANGE_RATES=bnr|off`; `app.ts` registers the rate route.
- **Others must do:** Aron and Dávid: see `HANDOFFS.md` (new fields and routes to use).
- **Next:** try the ANAF lookup and BNR rates live on a laptop; support the demo.
- **Blocked by:** nothing.

### 2026-12-05 05:00 · Dávid's two asks
- **Done:** approve refuses a shipment without a driver (409 `NO_DRIVER`, after the error
  check). Demo shipments' dates move to today on every server start, so a demo the day after
  seeding still shows "15 days left" / "1 day left"; no re-seed needed.
- **Changed:** `approveShipment`, `db/demoShipments.ts` (`refreshDemoDates`), `db/database.ts`,
  `shipments.repo.ts` (`saveShipmentDates`).
- **Others must do:** nothing. Dávid: the app can show the `NO_DRIVER` message as is.
- **Next:** BNR exchange rate, `POST /shipments/:id/vehicle` (SHOULD).
- **Blocked by:** nothing.

### 2026-12-05 04:00 · "Declaration needed?" + validators (all MUST backend done)
- **Done:** `declarationNeeded` is computed on every edit / read / approve: over 500 kg or over
  10,000 lei, with the reason, high-risk goods named. New checks: carrier CUI check digit, live
  ANAF register lookup of the carrier (unknown/inactive = error, ANAF silent = warning), border
  crossing vs supplier country, document lines vs its total weight.
- **Changed:** new `runChecks.ts`, `declarationRule.ts`, `modules/companies/`; `AppContext` has
  `companies`; env `COMPANY_LOOKUP=anaf|off` (default anaf). The XML sends the carrier CUI as digits only.
- **Others must do:** nothing required. Dávid: `declarationNeeded.reason` now comes from the
  backend; new warnings may show on `route.borderCrossing` and `transport.carrierCode`.
- **Next:** BNR exchange rate, `POST /shipments/:id/vehicle`.
- **Blocked by:** nothing. Try the live lookup once on a laptop with internet.

### 2026-12-05 03:00 · Document reading (`/extract`)
- **Done:** `POST /shipments/:id/extract` reads every stored photo, merges invoice + CMR (invoice:
  supplier, goods; CMR: transport, address), runs all checks → `needs_review`. Warns on CMR vs
  invoice gross weight and on values not in lei. Until Roby's task exists it returns the demo values.
- **Changed:** `modules/shipments/extraction.ts` (the reading contract), `extract.ts`, new route.
- **Others must do:** Roby: register task `shipment-extract` (contract in `HANDOFFS.md`).
  Dávid: `readDocuments` can call the route.
- **Next:** "Is a declaration needed?" rule, then validators.
- **Blocked by:** nothing (real reading waits on Roby).

### 2026-12-05 02:10 · Demo photos + delivery confirmation
- **Done:** s-demo's invoice and CMR photos are seeded (Review shows them).
  `POST /shipments/:id/confirm` `{ kind: full|partial|rejected, note? }` sends ANAF's
  `confirmare` for the UIT (passes ANAF's XSD + rules) and closes the shipment.
- **Changed:** `modules/shipments/confirm.ts`, `buildConfirmationXml` in `declaration.ts`,
  `waitForVerdict` shared in `submit.ts`, `db/demoShipments.ts`.
- **Others must do:** see `HANDOFFS.md` (Dávid: reset demo data, use `/confirm`).
- **Next:** `POST /shipments/:id/extract` (demo values until Roby's task).
- **Blocked by:** nothing.

### 2026-12-05 01:20 · Unblock new shipments for Dávid
- **Done:** a PATCH that writes fields on a `draft` moves it to `needs_review` (assigning only a
  driver does not), so a new shipment can be approved. Demo seed s-demo line 2 is now net 480,
  gross 500, value 3100 (same as `mockSeed.ts`).
- **Changed:** `shipments.service.ts`, `demoShipments.ts`. Existing databases keep the old
  numbers until `npm run seed -- --reset-shipments`.
- **Others must do:** Dávid: nothing; reset the demo data once.
- **Next:** `POST /shipments/:id/extract` (mock values until Roby's task), `/confirm`.
- **Blocked by:** nothing.

### 2026-12-04 22:10 · Document photo upload
- **Done:** `POST /shipments/:id/documents` takes the photo: `{ kind, imageBase64 }` (base64 or
  a data: URL; must really be JPEG/PNG/WebP/GIF; up to `AI_MAX_BODY_BYTES`, 6 MB by default).
  The document's `uri` becomes `/shipments/:id/documents/:documentId/image`, which serves the
  photo to logged-in operators. `{ kind, uri }` without a photo still works.
- **Changed:** new table `document_images` (shared `schema.ts`), `db/documentImages.repo.ts`.
  Body-limit tests now use `PATCH /shipments/:id` (incl. one line in Krisztian's `anaf.test.ts`).
- **Others must do:** Dávid: send the photo as `imageBase64` (e.g. `expo-image-picker` with
  `base64: true`). To show it, fetch the `uri` with the auth header (a plain `<Image>` sends none).
- **Next:** `POST /shipments/:id/extract` on the mock AI.
- **Blocked by:** nothing.

### 2026-12-04 22:00 · Step 6: driver routes
- **Done:** the driver app's routes, no login: `GET /drivers/:driverId/trips` → `DriverTrip[]`
  (the driver's shipments from `ready` on; no prices, no supplier; `routeFrom` = border crossing
  name, `routeTo` = delivery town, `clientName` = our company "BuildCo SRL") and
  `POST /drivers/:driverId/trips/:tripId/delivered` (declared → delivered; a second tap changes
  nothing; another driver's trip → 404; no UIT → 409). The operator sees `delivered` and an
  audit line "Driver <name>".
- **Changed:** `modules/drivers/` (service + routes), `listDriverShipments` in `shipments.repo.ts`.
- **Others must do:** Aron: in `app/services/driver.ts` set `USE_MOCK=false` and use
  `GET /drivers/${driverId}/trips` and `POST /drivers/${driverId}/trips/${tripId}/delivered`
  (the driver id the app picked from `GET /drivers`), instead of `/driver/shipments`.
- **Next:** photo upload for documents, `POST /shipments/:id/extract` on the mock AI until Roby's
  task lands, `POST /shipments/:id/confirm`.
- **Blocked by:** nothing.

### 2026-12-04 21:50 · Step 4: send to ANAF, get the UIT
- **Done:** `POST /shipments/:id/submit` (approved shipment) builds the XML, uploads it to
  Krisztian's simulator (`ctx.anaf`), waits for the verdict (~2 s) and returns the Shipment:
  `declared` with `uit`, `uitStartDate` (= transport date) and `uitValidityDays` 15. If ANAF
  refuses, the shipment goes back to `needs_review` with ANAF's messages as checks on field
  `anaf` (cleared by the next edit). ANAF down → 502, shipment stays `ready`. A double click
  uploads once.
- **Changed:** `modules/shipments/submit.ts`; backend extra `Shipment.anaf` (upload index and
  state; the app can ignore it).
- **Others must do:** Dávid: `submitShipment` can use the real route; show `anaf` checks on
  Review (they are general errors, not tied to one input). Krisztian: nothing; uploads go
  through `ctx.anaf.upload(xml, "90000650", userId)`.
- **Next:** step 5, `POST /shipments/:id/extract` with Roby's AI task.
- **Blocked by:** nothing for step 5 itself; needs Roby's task name and output shape.

### 2026-12-04 21:40 · Step 3: declaration checks + XML
- **Done:** `GET /shipments/:id/xml` → `{ xml, valid, errors }`. The XML is ANAF e-Transport v2,
  op 10, and is checked by Krisztian's validator (ANAF's XSD + Schematron). Clean demo shipments
  and the demo documents' declaration pass. Field checks now cover every required field
  (supplier, EU country, goods, unit, weights, value, plate, carrier, date, border crossing,
  delivery town, documents), in English, per field; approve re-runs them on the server.
  Template `items` and `agent` modules removed (and the app's unused `services/agent.ts`).
- **Changed:** `modules/shipments/declaration.ts` (XML, unit codes, county of county seats,
  EU list, declarant CUI 90000650 = ANAF's test CUI). Backend extras on `Shipment` (the app can
  ignore them): `transport.carrierCode` (carrier CUI, ANAF rule BR-043 needs it for a Romanian
  carrier; kept when a PATCH leaves it out) and `documents[].number` / `.date` (optional on
  `POST /documents`). `items` table dropped (shared `schema.ts`).
- **Others must do:** Dávid: `getXml` can use the real route; Review needs a "Carrier CUI"
  field (`transport.carrierCode`, error check on that field) and the delivery address as
  "Street, Town" (only county seats are recognised for now).
- **Next:** step 4, `POST /shipments/:id/submit` → ANAF simulator → UIT.
- **Blocked by:** nothing.

### 2026-12-04 21:25 · Step 2: shipment routes
- **Done:** shipments live in the backend. On start it holds the same 8 demo shipments as the
  app's `mockSeed.ts`. Routes (operator login): `GET /shipments`, `POST /shipments`,
  `GET /shipments/:id`, `PATCH /shipments/:id`, `POST /shipments/:id/documents`,
  `POST /shipments/:id/approve`. Answers are the plain `Shipment` / `Shipment[]` of
  `frontend/src/types.ts`. Edits re-run the plate / NC / weight checks; approve needs no errors;
  edits are blocked once sent to ANAF; every change adds an audit line with the operator's email.
- **Changed:** new `shipments` table (shared `schema.ts`), `db/shipments.repo.ts`,
  `db/demoShipments.ts`, `modules/shipments/`. `npm run seed -- --reset-shipments` puts the demo back.
- **Others must do:** Dávid: set `USE_MOCK=false` in `web/services/shipments.ts`; `getShipment` can
  call `GET /shipments/:id`. Seed bug to fix in `mockSeed.ts` (backend copied it unchanged):
  s-demo line 2 has net 520 kg > gross 500 kg, so after an edit it shows "Gross weight is below
  net weight".
- **Next:** step 3, declaration checks + `GET /shipments/:id/xml`.
- **Blocked by:** nothing. Still mock in the app: `/extract` (step 5), `/xml` (step 3),
  `/submit` (step 4), `/confirm` and driver routes (step 6).

### 2026-12-04 21:10 · Step 1b: drivers without login
- **Done:** drivers have no login. `GET /drivers` is public and returns `[{ id, name }]`
  (`d-1` Kovács István, `d-2` Pop Andrei, created on server start).
- **Changed:** new `drivers` table (shared `schema.ts`), `db/drivers.repo.ts`. Removed the
  driver role, driver accounts, `SEED_DRIVER_PASSWORD` and the users-table upgrade from step 1.
- **Others must do:** Aron: drop driver login, driver picks their name from `GET /drivers`.
  Dávid: `listDrivers()` can call the real route.
- **Next:** step 2, shipment routes on seeded data (matching `Shipment` in `frontend/src/types.ts`).
- **Blocked by:** nothing.

### 2026-12-04 21:04 · Step 1: driver accounts (replaced by 1b)
- **Done:** driver role, two seeded driver accounts, `GET /drivers` for operators.

## Roby: AI

### 2026-12-06 · Recognize invoice columns from photo OCR

- **Done.** The TypeScript parser groups OCR bounding boxes into invoice rows and uses the detected headers to separate NC codes, quantities, weights and prices. The photo reader sends these rows as evidence to the model. The PDF path is independent of photo OCR.
- **Changed.** Backend only. Older OCR scripts still work with one pass. The local OCR script with the MinimumLongEdge option supports the additional invoice passes.

### 2026-12-06 · Add local photo OCR evidence

- **Done.** Optional Windows OCR sends a transcript with the existing photo. Recognizable CMR boxes 11 and 12 are separated by their positions. Verified 640 kg on the German CMR using the local OCR tool and Ministral.
- **Changed.** Photo extraction, task input and backend tests. Hosts can configure PHOTO_OCR_SCRIPT and PHOTO_OCR_LANGUAGE.
- **Next.** Improve recognition of faint volume cells and invoice row weights.

### 2026-12-06 00:46 · Verify extracted invoice and CMR weights

- **Done.** Unverified goods weights stay empty for review. The extractor drops the NC placeholder and net weights above the document gross total. CMR photo totals must reconcile with box 11 detail cells.
- **Changed.** Shipment extraction, goods grouping, and regression tests. No public API shape change.
- **Others must do.** Verify missing goods weights against the source before declaration.
- **Next.** Check remaining translation and carrier identifier differences in the case 02 benchmark.

### 2026-12-05 · Check driver photos at upload

- **Done:** Driver uploads use the shipment extractor before saving. An empty reading returns HTTP 422 with `PHOTO_UNREADABLE`, which the driver app already handles.
- **Changed:** Driver photo service and route tests.
- **Next:** Verify readable, blurry and unrelated photos from a phone against the shared LM Studio model.


### 2026-12-05 19:47 - Run the shared backend on Roby's laptop

- **Done:** Created the local SQLite database and seeded accounts. Verified backend health over the laptop's Wi-Fi address and ran a synthetic invoice through Ministral 3B on the same laptop.
- **Changed:** Updated `SHARED-BACKEND.md` and the team handoffs. The host address is set locally in `frontend/.env`.
- **Others must do:** Use Roby's current Wi-Fi IPv4 address for Expo and the demo APK.
- **Next:** Verify `/health` and the app from a separate phone on the demo network.
- **Blocked by:** A phone check on the shared Wi-Fi.

### 2026-12-05 18:02 - Add multilingual invoice fixtures
- **Done:** Ten synthetic PDF invoices in ten languages add 260 checks, including all 18 quantity-unit codes in the supplied reference list. Two invoices check that goods with the same NC code and different units stay on separate rows.
- **Accuracy:** Ministral 3B scored 244/260 (93.8%), with 16 empty fields and no wrong values. All 20 unit fields passed. The empty readings were gross weight, supplier identifiers or country, and three NC codes.
- **Changed:** `backend/eval/extract/` PDFs and answer key.
- **Others must do:** Nothing.
- **Next:** Re-run with `npm run ai:accuracy -- --case "Multilingual mock invoice"`.
- **Blocked by:** Nothing.

### 2026-12-05 - Reconcile the original invoice PDFs

- The Craiova and Targoviste PDFs contain two invoices each. Verified that the pages in all four existing invoice fixtures match the extracted text of the originals. The filed notices are outcome references and the invoice run uses only invoice inputs.
- Local Ministral 3B invoice checks went from 141/148 to 148/148 in the final run. The intermediate run with a looser reconciliation check scored 145/148. These invoices informed the changes.
- Read a unique labelled French VAT ID directly from invoice text. Drop clearly unpriced preparation or duplicate total rows when the remaining priced lines reconcile to the printed EX WORKS total. Added French quantity aliases using the supplied ANAF references.
- The backend still reads one invoice per extraction. The score covers fields and per-invoice derived goods rows. It does not cover combining two invoices into one final notice.

### 2026-12-05 17:48 – Add fictitious lighting invoices
- **Done:** Four mock PDF invoices with answer keys cover supplier VAT in the footer, NC legends, unpriced services, and totals on continuation pages. Ministral 3B scored 132/148 (89%, 0 empty, 16 wrong). It included the Intracom label in four VAT IDs and returned the full NC code on all 12 goods lines. The derived NC rows all passed.
- **Changed:** Extraction fixtures and their PDF generator.
- **Others must do:** Nothing.
- **Next:** Compare future prompt changes with `npm run ai:accuracy -- --case "Mock invoice"`.
- **Blocked by:** Nothing.

### 2026-12-05 - Compare extraction with filed ANAF notifications

- Read both filed notifications against the four source invoices and the transport request. Craiova groups invoices 26118460 and 26118459 into 48 pieces, 676 kg and 45,375.16 lei. Targoviste groups invoices 26118448 and 26118447 into 5 pieces, 180 kg and 34,149.14 lei. Both show the Romanian buyer as Declarant and French seller as Partner.
- Added the role distinction to the invoice prompt. Ministral 3B scored 149/156 on the five real source documents (2 empty, 5 wrong), versus 148/156 for the previous prompt. The notifications are reference outcomes, not inputs to the extraction task.
- Remaining errors: supplier VAT text includes labels or Siret, one service line enters goods and disrupts grouping and weight, and the request date is empty.


### 2026-12-05 - Tune extraction against the original invoice layout and request

- Compared three prompt variants with the same local Ministral 3B and the existing scoring rules. Across all nine samples they scored 219, 214 and 220 out of 228 respectively.
- Selected the third variant. The four real invoices and request improved from 117/156 (23 empty, 16 wrong) to 148/156 (2 empty, 6 wrong). Demo fixtures scored 72/72. These documents were used for tuning.
- Remaining errors involve VAT identifiers, a preparation service counted as goods and its downstream grouping and weight, and the request date. No schema or API changes.

### 2026-12-05 16:42 - Invoice currency prompt experiment

The three baseline runs scored 59, 60 and 59 out of 69. All three missed the German invoice currency.
With invoice-only guidance to read the amount heading and return RON for lei, one local Ministral 3B run at temperature zero scored 60/69 (3 empty, 6 wrong).
The invoice photo returned RON and scored 21/22 (8.9 s). The CMR scored 12/12 (5.8 s) and the email 10/10 (2.8 s).
The French PDF dropped from 18/25 to 17/25 (7.7 s) because a line value changed from 1104.32 to 1043.2. The prompt still needs work before demo use.

### 2026-12-05 15:55 — Extraction test log

[Full test log](../backend/eval/extract/RESULTS.md) includes both full runs, the standalone e-mail and PDF checks, the 69 field verdicts from the repeat, and the repository checks. The German invoice's plate improved on the repeat. Its currency and the French invoice's seven misses still need attention. Next step is an invoice prompt experiment. No action needed from teammates.

### 2026-12-05 15:37 — Ministral 3B extraction baseline

Ran `npm.cmd run ai:accuracy` from `backend/` with LM Studio, provider `openai-compatible` and model `mistralai/ministral-3-3b`. This was a single run on the four fictitious samples at `003b385`, before prompt tuning. The score includes both extracted fields and checks on the rows the backend builds.

| Sample | Right | Empty | Wrong | Time |
|---|---:|---:|---:|---:|
| German invoice photo | 19 | 1 | 2 | 12.3 s |
| CMR photo | 12 | 0 | 0 | 5.9 s |
| French PDF invoice | 18 | 3 | 4 | 7.7 s |
| Romanian transport e-mail | 10 | 0 | 0 | 3.0 s |
| **Total (69 checks)** | **59 (86%)** | **4** | **6** | |

- **German invoice.** Supplier country was empty. The model read EUR for RON and dropped the leading HU from the truck plate.
- **French invoice.** The model copied whole legend entries into two line-level NC fields, read 1 for a quantity of 40, and missed the 640 kg total. The backend produced three rows instead of two, with the two expected NC codes missing from the scored rows.
- **Next.** Test an invoice-only example that separates a printed NC key from its footer mapping. Compare with this baseline and recheck the CMR and e-mail.
- **Team action.** None for this baseline.

## Krisztian: ANAF simulator

### 2026-12-05 23:00 · Document reading waits 180 s
- **Done:** "Read documents" (web) and the driver's photo upload wait 180 s instead of 60 s; the backend's
  per-call model limit is 120 s by default (was 60 s). A timeout now shows "The server is taking long to answer"
  (code `TIMEOUT`, still status 0) instead of "Cannot reach the server". Design: `docs/design/specs/2026-12-05-read-timeout-design.md`.
- **Changed:** shared `frontend/src/services/apiClient.ts` (+`MODEL_READ_TIMEOUT_MS`, `TIMEOUT` code);
  `web/services/shipments.ts` (Dávid), `app/services/driver.ts` (Aron); `backend/src/config/env.ts` and
  `.env.example` (`AI_TIMEOUT_MS` 120000); `SHARED-BACKEND.md`.
- **Others must do:** everyone: set `AI_TIMEOUT_MS=120000` in your `backend/.env` (or delete the line). Roby: the same on the shared laptop.
- **Next:** backup video, app name.
- **Blocked by:** nothing.

### 2026-12-05 22:30 · Pitch: accuracy and the empty-app demo
- **Done:** `docs/PITCH.md`: accuracy is now Qwen 3.5 9B on a laptop, 634/636 fields (99.7%) on 23
  documents in 11 languages, 5 of them real, 0 wrong (Dominik's run, `benchmark/photos/`); the live demo
  starts from an empty app (add a driver → upload invoice + CMR, paste the e-mail → Read → Review →
  ANAF simulator → UIT → Delivered → confirm). The slides (white version, not in the repo) say the same.
- **Changed:** docs only.
- **Others must do:** Dávid: `readDocuments` gives up after 60 s, and Qwen took 21-74 s per document in
  that run (invoice + CMR + e-mail is about 60 s); time "Read documents" on the demo laptop before the demo.
- **Next:** backup video; the app name.
- **Blocked by:** the app name (team decision).

### 2026-12-05 · Pitch text
- **Done:** slide-by-slide pitch text in `docs/PITCH.md`: the problem (research numbers), then
  the app. BMW research removed from `research-numbers.md` and `PROJECT.md`.
- **Changed:** docs only.
- **Others must do:** fill `[app name]` once the team picks one. Accuracy filled in: 86%, Roby's Ministral 3B baseline.
- **Next:** slides from `docs/PITCH.md`.
- **Blocked by:** nothing.

### 2026-12-05 13:48 · e-Transport test cases
- **Done:** 6 test cases in `docs/etransport/test-cases/`: 01 anonymised real case (4 French
  invoices → 2 UITs by delivery address), 02 DE invoice + CMR, 03 PL in PLN, 04 HU,
  05 IT below threshold (no UIT), 06 NL total mismatch. Each has PDF/PNG, `email.txt`,
  `expected.json` and the expected XML. `render.ps1` rebuilds the PDF/PNG (headless Edge).
- **Changed:** new test `backend/tests/testCases.test.ts` (XML passes XSD + Schematron, sums
  match). No routes, tables or shared files.
- **Others must do:** Roby: run the AI reading on these cases and measure accuracy against
  `expected.json`. Everyone: rates in them are placeholders (EUR 5.085, PLN 1.19), not BNR.
- **Next:** simulator shortcuts in GAPS; more real documents from Robi's contact.
- **Blocked by:** nothing.

### 2026-12-05 12:50 · Research numbers for the pitch
- **Done:** fines, UIT volume, declaring firms, competitor prices and our price proposal in
  `docs/PROJECT.md` §1 and §3; sources and detail in `docs/research-numbers.md`.
- **Changed:** docs only.
- **Others must do:** pitch: use only these numbers.
- **Next:** test cases.
- **Blocked by:** nothing.

### 2026-12-04 23:09 · ANAF simulator on main
- **Done:** local stand-in for ANAF e-Transport. Checks the XML against ANAF's official XSD and
  Schematron, answers in ANAF's JSON shapes, returns a UIT when valid.
- **Changed:** `backend/src/modules/anaf/` (validator, uit, simulatedAnafClient, anafClient,
  repo, schema, routes, compiled `rules/`); new table `anaf_uploads`; `env.ts` (`ANAF_MODE`,
  default `simulated`), `context.ts` (`ctx.anaf`), `app.ts`, `server.ts`, `tests/helpers.ts`,
  `.env.example`; driver's TripDetail label "UIT code · Simulated ANAF".
  Routes (login needed): `POST /anaf-sim/upload/ETRANSP/:cif/2`, `GET /anaf-sim/stareMesaj/:index`,
  `GET /anaf-sim/lista/:days/:cif`.
- **Others must do:** Dominik: from shipments, check CIF `^\d{2,10}$`, call
  `ctx.anaf.upload(xml, cif, ownerId)`, poll `ctx.anaf.status(index, ownerId)` until not
  `in prelucrare` (~2 s): `ok`, `nok` ([BR-xxx] errors) or `XML cu erori nepreluat de sistem`.
- **Next / open:** BR-216 and BR-217 have no id in `business-rules.json`; CIF in URL not
  matched against `codDeclarant`; Schematron crash gives 500; `confirmare`, `modifVehicul`,
  `stergere` do not look up the referenced UIT. Mobile typecheck: run by Dominik, passes.
- **Blocked by:** nothing.

## Dávid: operator web app

### 2026-12-06 13:30 · Lean Canvas matches the corrected pitch
- **Done:** canvas grid and text follow Krisztian's corrections (`92fef20`, `742c1c6`): new UVP line, fine
  20,000-100,000 lei with 12-month repeat confiscation, "typed in by hand" instead of "nobody declares purchases".
- **Changed:** `docs/LEAN_CANVAS.md` only.
- **Others must do:** nothing
- **Next:** dress rehearsal on the shared backend (`REHEARSAL.md`).
- **Blocked by:** nothing

### 2026-12-06 13:00 · Lean Canvas for the pitch
- **Done:** `docs/LEAN_CANVAS.md`: 9-box Lean Canvas (slide-ready grid plus box-by-box text), built from
  PITCH.md and research-numbers.md. Channels, Costs and Key metrics are marked *(proposal)*.
- **Changed:** `docs/PITCH.md` gets one line: optional slide 9b points to the canvas.
- **Others must do:** Krisztian: check the proposal boxes and put the canvas into the slides if we use it.
- **Next:** dress rehearsal on the shared backend (`REHEARSAL.md`).
- **Blocked by:** nothing

### 2026-12-06 12:00 · Driver plate required, kept in sync with the phone
- **Done:** adding a driver needs a truck plate (office form and backend); Edit cannot clear it; old drivers
  without one show "No truck plate: press Edit and add one". The phone re-reads its driver on every My trips
  poll and shows the plate; an accepted truck change becomes the driver's usual plate.
- **Changed:** backend `drivers.routes.ts` (`POST /drivers` plate required, PATCH plate optional, never null),
  `vehicle.ts`; web `AddDriverForm`, `DriversScreen`, `services/shipments.ts`; phone `DriverContext`
  (`refreshMe`), `MyTripsScreen`, app strings `trips.yourTruck`. Tests updated.
- **Others must do:** Dominik, Aron: FYIs in HANDOFFS. Anyone calling `POST /drivers` must send a plate.
- **Next:** dress rehearsal on the shared backend (`REHEARSAL.md`).
- **Blocked by:** nothing

### 2026-12-06 11:15 · Driver on New shipment, quieter notes, longer AI wait
- **Done:** New shipment has a Driver card (pick or add a driver, saved on the draft; reading keeps it), so
  Review no longer asks for it. The reading screen says just "AI analyzing the documents…" (no seconds, no
  "1-3 minutes"). The EUR → lei conversion note and the "total gross weight shared by net weight" note are
  now `ok` level: grey notes, not warnings. AI waits up to 10 min per call, the browser 30 min per read.
- **Changed:** backend `invoiceGoods.ts` + `extract.ts` (two notes warning → ok, tests updated),
  `config/env.ts` (`AI_TIMEOUT_MS` default 600 000, max 1 800 000), `.env.example`;
  frontend `services/apiClient.ts` (`MODEL_READ_TIMEOUT_MS` 30 min).
- **Others must do:** everyone: set `AI_TIMEOUT_MS=600000` in your own `backend/.env` (some had 60000,
  which cut the model off after 60 s).
- **Next:** dress rehearsal on the shared backend (`REHEARSAL.md`).
- **Blocked by:** nothing

### 2026-12-06 11:00 · Teammates' changes checked live; three fixes
- **Done:** clicked through everything teammates built in my screens on a local backend: Drivers screen (add with
  plate, login code once, New code, Edit plate), office header and back arrow, CargoPass plates, UIT pass, Valid and
  Closed stamps, Capture stores nothing until the first save. No console errors. Fixed (6bedc1d): Inbox Delete draft sat
  inside the row's button (GAPS, Aron), now beside it; a closed shipment still showed three greyed-out confirm
  buttons, now only "You confirmed…"; below 600 px the header menu ran over the wordmark, now the wordmark text and
  "Office" pill hide there.
- **Changed:** `web/screens/InboxScreen.tsx`, `web/screens/ShipmentDetailScreen.tsx`, `web/components/HomeButton.tsx`,
  `web/components/OfficeHeader.tsx` (Dominik's, `NARROW_HEADER`). HANDOFFS ticked.
- **Others must do:** Dominik: pull before touching the header (FYI in your HANDOFFS).
- **Next:** dress rehearsal on the shared backend (`REHEARSAL.md`).
- **Blocked by:** the demo laptop / shared backend being up.

### 2026-12-06 01:00 · Manage drivers in Settings
- **Done:** Settings → Drivers lists every driver with "Edit name" (in place) and "Delete driver" (asks
  first; refused while the driver is on an open shipment, the server says which); adding, renaming and
  deleting show a short note at the bottom ("Kovács István added"). Checked live on the local backend.
- **Changed:** backend `PATCH` / `DELETE /drivers/:driverId` (`647799a`, Dominik told); frontend `15fc5a2`: new
  `web/components/DriversCard.tsx`, `web/components/Toast.tsx`, `screens/SettingsScreen.tsx` (shared), word list.
- **Others must do:** Dominik: pull and restart the shared backend (both new routes).
- **Next:** run the test invoice again on the shared backend.
- **Blocked by:** nothing.

### 2026-12-06 00:40 · Save draft; discard what was not saved
- **Done:** New shipment is kept only when the operator taps "Save draft" or reads it. Leaving an empty new
  one discards it quietly; with papers or an e-mail a dialog asks Discard / Save draft / Keep editing.
  Running → Drafts has "Delete draft" (with a confirm). Checked live: empty leave, discard, save, delete.
- **Changed:** backend `DELETE /shipments/:id` (drafts only, `797a014`, Dominik told); frontend `757f4fb`:
  `navigation/types.ts` (shared: `Capture.fresh`), Capture, Inbox, `RemovePageButton` (own texts), word list.
- **Others must do:** Dominik: pull and restart the shared backend.
- **Next:** driver management in Settings (edit, delete, "added" toast).
- **Blocked by:** nothing.

### 2026-12-05 23:55 · Border crossing as a searchable dropdown (done by Aron)
- **Done:** the border crossing on Review is one field with a dropdown and a search box (name without diacritics,
  code or country; Hungarian crossings first, an exact code on top; Enter picks the first match, Esc closes). It
  replaces the 38 buttons, "Show all 38" and the "Change" line, which sat outside the card. Checked in the
  browser: "bors" → 2 Borș, 38 Borș 2 - A3; Enter picked 2 Borș; Esc closed.
- **Changed:** new `web/components/BorderPicker.tsx`, `web/logic/borderCrossings.ts` (`searchCrossings`,
  `crossingLabel` + test), `ReviewScreen.tsx`, strings (`review.pickCrossing`, `searchCrossing`, `noCrossing`).
- **Others must do:** nothing.
- **Next:** nothing.
- **Blocked by:** nothing.

### 2026-12-05 23:45 · Review with less text (done by Aron)
- **Done:** hints under fields ("2-letter code…", "YYYY-MM-DD"…) and OK notes at fields show only while the
  field is focused or has an error/warning; where a value came from ("from the CMR", "typed by …") sits on the
  field's label line and still opens the paper; goods OK notes fold into "N notes"; the fixed Operation card is
  gone (the summary says intra-EU acquisition); a chosen border crossing shows as one line with "Change"; the
  transport e-mail is an "Add transport e-mail" button on Review until used (Capture unchanged); Documents sits
  next to Partner. Checked in the browser at 1440 px (focus hint, Change, folded list, sources).
- **Changed:** `web/screens/ReviewScreen.tsx` (SourceLines → SourceTag), `web/components/FieldRow.tsx`,
  `web/components/TransportEmailBox.tsx` (`collapsible`), shared `components/AppTextField.tsx`
  (optional `labelAccessory`, additive), strings (`review.notes`, `review.change`, `email.add`).
- **Others must do:** Dávid: pull before editing Review / FieldRow (HANDOFFS).
- **Next:** nothing.
- **Blocked by:** nothing.

### 2026-12-05 23:20 · Calm Workspace colours for the office web (done by Aron)
- **Done:** the operator web app has its own look: ~90% white and cool gray, one blue (`#2563EB`) for actions,
  category badges (Papers, To fix, Check, Truck, column headers, tabs, "UIT required") in a soft blue, status
  colours only as soft tints (green ok, amber warning, red error). No more yellow or solid red badges on the web.
  Calm dark set for dark mode. The driver app (phone and `?pane=driver`) keeps the road-sign look. Checked in the
  browser: Inbox and Review in light and dark, driver view unchanged.
- **Changed:** shared `theme/tokens.ts` (new `calmLightPalette`, `calmDarkPalette`; old palettes untouched),
  shared `theme/ThemeContext.tsx` (operator web picks the calm set), `web/screens/InboxScreen.tsx` (badge tones).
- **Others must do:** Dávid: new web colours come from the palette as before; `accent` is soft blue on the web now.
- **Next:** nothing.
- **Blocked by:** nothing.

### 2026-12-05 20:50 · Driver: unreadable photo message
- **Done:** on Send papers, a photo the server refuses with 422 `PHOTO_UNREADABLE` is cleared and its slot says
  "This photo is blurry or shows nothing. Take it again." (RO too); photos already sent stay sent; every
  other error shows as before (`d65531d`). Tested with a faked 422 in the browser; the real check is Roby's.
- **Changed:** `app/screens/SendPapersScreen.tsx`, `app/i18n/strings.ts` (Aron's files, with Dávid's OK; Aron told).
- **Others must do:** Roby/Dominik: answer 422 with code `PHOTO_UNREADABLE` exactly (`HANDOFFS.md`).
- **Next:** Review notes check; end-to-end on the shared backend.
- **Blocked by:** Roby's backend flag for a real test.

### 2026-12-05 20:30 · Needs you columns drop down
- **Done:** the four columns are buttons (name + count + chevron); a tap drops that column's cards down, another tap folds them (`c044a4d`). All start folded.
- **Changed:** `web/screens/InboxScreen.tsx` only.
- **Others must do:** nothing.
- **Next:** Review notes check; end-to-end on the shared backend.
- **Blocked by:** nothing.

### 2026-12-05 20:15 · Add drivers; Needs you in four columns
- **Done:** the office adds drivers: a "Drivers" card in Settings (list + name field) and "Add driver"
  under Review's driver picker, which also picks the new driver. Empty list says "No drivers yet: add one."
  Needs you is four columns (Papers | To fix | On the road | Ready to send), newest change on top,
  each card with a time tag ("18:23" today, "4 dec., 18:23" before); they stack below 1024 px.
  The papers card reads "Kovács István · CJ55NEW" / "3 photos". Checked live at laptop width and 390 px.
- **Changed:** `web/logic/inbox.ts` (`InboxCard.at`, `COLUMNS`, `inboxColumns`, `lastChange`, `timeTag`; the
  old ORDER sort is gone), new `web/components/AddDriverForm.tsx`, `createDriver` in `web/services/shipments.ts`,
  `screens/SettingsScreen.tsx` (shared), word list (`drivers`, `inbox.column`, `cards.photos`).
- **Others must do:** Dominik + Roby: 422 `PHOTO_UNREADABLE` on the driver's photo route; Aron: show it on
  Send papers (both in `HANDOFFS.md`).
- **Next:** check Review's new "check it" notes per field; end-to-end on the shared backend.
- **Blocked by:** Dominik's IP for the shared backend.

### 2026-12-05 18:10 · Review in bands, paper in a side panel (done by Aron, covering until 19:40)
- **Done:** Review is bands across the page: [summary | needs attention], [operation | partner], goods notes,
  goods lines 3 across (2 / 1 on narrower screens), [transport | route], [documents | e-mail], approve. The
  paper opens in a right side panel from "Show paper" in the header or any "from the CMR / invoice" link (on
  that page); ✕, Esc or a click outside closes it. "Convert from EUR" moved under the card's fields. Checked
  in the browser at 1440×900 and 390×844 (no sideways scroll; panel, Esc and the CMR link work).
  Also found: a duplicate goods row comes from the same invoice photo read twice (asked Dominik, HANDOFFS).
- **Changed:** `ReviewScreen.tsx` (layout, panel, header button), `GoodsLineCard` (`style`, two fields a row,
  converter line), strings (`review.paper`, `review.hidePaper`, EN + RO). Design in `docs/design/specs/`.
- **Others must do:** Dávid: pull before editing Review (HANDOFFS).
- **Next:** nothing open in Dávid's list.
- **Blocked by:** nothing.

### 2026-12-05 17:55 · EUR conversion on Review (done by Aron, covering until 19:40)
- **Done:** each goods line has "Convert from EUR" under the lei value: EUR amount → lei at the BNR
  rate of the invoice date (today when none was read), rounded to bani, saved like a typed value; it
  shows "1240.5 EUR × 5.3489 (BNR, 2026-12-04) = 6635.31 lei". No rate → "No BNR rate for that day.
  Type the value in lei." EN + RO. Checked in the browser with the live BNR rate (`9a5dceb`).
  Frontend only; uses Dominik's existing `GET /exchange-rates/:currency`.
- **Changed:** new `web/components/EurConverter.tsx`, `web/logic/eurToLei.ts` (+ test), `getRate` in
  `web/services/shipments.ts`, `GoodsLineCard` (`rateDate`), `ReviewScreen`, strings.
- **Others must do:** nothing. Needs internet on the backend (BNR); typing lei still works offline.
- **Next:** Dávid's list is empty apart from shortcuts.
- **Blocked by:** nothing.

### 2026-12-05 17:40 · Font polish, Capture add/remove guard (done by Aron, covering until 19:40)
- **Done:** Declaration XML in Overpass Mono (`fontFamily.mono`, platform font shortcut removed);
  `presentation.html` headings in Overpass 600 (font file copied to `public/fonts/`, weight 700 → 600
  like the app). On Capture a page removal now blocks Add and Read, and Remove waits while a page is
  being added. Not looked at in the browser (Declaration needs an approved shipment); typecheck + tests.
- **Changed:** `DeclarationScreen`, `public/presentation.html`, new `public/fonts/Overpass_600SemiBold.ttf`,
  `RemovePageButton` (`disabled` prop), `CaptureScreen`.
- **Others must do:** nothing.
- **Next:** EUR rate lookup (design first).
- **Blocked by:** nothing.

### 2026-12-05 17:25 · Remove page on Capture and Review (done by Aron, covering until 19:40)
- **Done:** Review's document viewer has "Remove page" for the page on screen; Capture has "Remove last
  page" on each paper. Both ask "Remove this page? It cannot be undone." first, only show on drafts and
  shipments waiting for review, and then say "Page removed. Fields already read from it stay: check
  them, or read the documents again." A 409 shows the server's message in a red banner. In Review the
  remove waits behind field saves still being sent. Checked in the browser on a new draft: Cancel,
  remove on Capture (2 → 1 page, note in the slot), Read documents, remove page 2 of 2 in Review
  (viewer back on page 1). Design + plan in `docs/design/` (`7a87fca`..`91d425f`).
- **Changed:** `web/services/shipments.ts` (`removeDocument`), new `web/logic/pages.ts` (+ test),
  new `web/components/RemovePageButton.tsx`, `DocumentViewer` (`onRemove` prop), `ReviewScreen`,
  `CaptureScreen`, `web/i18n/strings.ts` (`pages` group, EN + RO).
- **Others must do:** nothing. Dominik's route was enough.
- **Next:** Overpass Mono for the Declaration XML, Overpass in `presentation.html`.
- **Blocked by:** nothing.

### 2026-12-05 17:10 · Romanian checked on the remaining screens (done by Aron, covering until 19:40)
- **Done:** read the shipment screen, Declaration, document viewer and e-mail box in Romanian and English,
  and looked at them in the browser at laptop width (shipment, viewer, Capture + e-mail box: nothing cut
  off; Declaration not opened, it needs an approved shipment). Fixed: two English sentences left on the
  shipment screen ("The driver reports a new truck", "You confirmed this shipment"), now in both lists;
  Romanian grammar ("Factură adăugat", "Respinge-o" pointing at the goods, "Valid" for a declaration,
  "atinsă" on every timeline step, "Camion schimbat pe"); English "Transport · Transport" and
  "In processing". Removed the unused `DOCUMENT_LABEL` and the unused timeline labels.
- **Changed:** `web/i18n/strings.ts` (new `detail.newTruck`, `detail.confirmed`), `ShipmentDetailScreen`,
  `DocumentViewer`, `ReviewScreen` (import only).
- **Others must do:** nothing. Server check messages still English (Dominik, GAPS).
- **Next:** "Remove page" on Capture and Review.
- **Blocked by:** nothing.

### 2026-12-05 16:30 · Operator app in Romanian (done by Aron, Dávid approved)
- **Done:** every operator text in English and Romanian (`web/i18n/strings.ts`, typed): Inbox and its
  cards, Capture, Review (field labels show the ANAF term alone in Romanian), shipment screen,
  Declaration, document viewer, e-mail box, Login, Settings (new "Limbă" row), titles, tabs. RO | EN
  switch in Settings and in the Inbox header, right of the title (`78619c0`); one choice per pane, saved;
  first default = browser language.
  Checked in the browser: Inbox, Review, Settings in Romanian; the choice survives a reload.
- **Changed:** `App.tsx` (shared: language provider for both sides), `i18n/LanguageContext.tsx` (moved
  from `app/i18n`), Dávid's `web/*` screens and components, Login, Settings, navigation.
- **Others must do:** Dominik: check messages and notes come from the server in English, so Romanian
  Review / Inbox mix languages (HANDOFFS). Dávid: nothing; new texts go in both word lists.
- **Next:** server texts in Romanian.
- **Blocked by:** nothing.

### 2026-12-05 15:45 · PDF flow and No UIT badge checked live, polish (done by Aron, Dávid approved)
- **Done:** Dávid's open list, while his Claude was out. Checked in the browser (local backend, mock AI):
  Capture "Add PDF" with `invoice-lumiere.pdf` → "PDF" tile "From the office · user@… · 15:41";
  Review viewer "Open PDF" opens a new tab (`_blank`) with an `application/pdf` blob, 2,748 bytes,
  `%PDF-1.4` (the in-app browser pane cannot show it, Chrome's viewer can); `scan-blank.pdf` →
  "The invoice PDF has no text (a scan?): upload a photo of it instead". A load set to 370 kg /
  5,000 lei, approved with a driver → "No UIT needed" at the top of ShipmentDetail and in Inbox →
  Running → "No UIT needed". Nothing broke. Polish (`2b51506`, `dd0e1ea`): PDF blob URLs freed when the
  viewer / Capture closes (checked: the URL fails after leaving Review); "Add PDF" (and the demo
  button) spin on their own; "Show all" only for e-mails over 4 lines / 280 characters; a failed
  remove says "Could not remove the e-mail"; Read documents waits while the e-mail saves or is
  removed, with a hint that fits both.
- **Changed:** `web/services/shipments.ts` (`releasePapers`), `web/components/DocumentViewer.tsx`,
  `web/screens/CaptureScreen.tsx`, `web/components/TransportEmailBox.tsx`. Commits by Aron's git name.
- **Others must do:** Dávid: the BNR lookup is left for you to design; the route exists already
  (`GET /exchange-rates/EUR?date=YYYY-MM-DD` → `{ rate, date }`), nothing needed from Dominik.
- **Next:** BNR lookup for a hand-typed EUR value (Dávid).
- **Blocked by:** nothing.

### 2026-12-05 21:00 · No UIT needed badge
- **Done:** a ready load that needs no UIT shows Aron's "No UIT needed" badge in the Inbox (No UIT needed section) and on the shipment, instead of no badge.
- **Changed:** `InboxScreen.tsx`, `ShipmentDetailScreen.tsx` (mine only).
- **Others must do:** nothing.
- **Next:** waiting for the team.
- **Blocked by:** nothing.

### 2026-12-05 20:30 · PDF invoices, the transport e-mail, trailer plate (FRONTEND-CHANGES §3)
- **Done:** Capture has "Add PDF" (web) next to photos, sent as `pdfBase64`; a PDF shows as a "PDF"
  tile and opens with "Open PDF" (web). A "Transport e-mail" box on Capture and Review: paste,
  "Who sent it?" (Buyer default), Save; stored e-mail shown with its sender, who and when,
  Replace / Remove. Read documents works with only the e-mail, and waits while pasted text is
  unsaved. Review has an optional Trailer plate; fields read from the e-mail say "from the
  transport e-mail"; the new border, plate and date warnings show at their fields; a scanned PDF
  gives "upload a photo". Checked live with `invoice-lumiere.pdf` + `email-lumiere.txt`: trailer
  HUXYZ987 and border 38 from the e-mail.
- **Changed:** `frontend/src/types.ts` (shared: `transport.trailerPlate`, `transportRequest`,
  `"request"` source, `"transport.trailerPlate"` key), `web/services/shipments.ts`
  (`addDocument(…, { imageBase64 } | { pdfBase64 })`, `setTransportRequest`, `fetchDocument`),
  new `web/services/pickPdf.ts`, `web/components/SourcePicker.tsx`, `web/components/TransportEmailBox.tsx`.
- **Others must do:** Dominik: the goods note "…written by the AI…" breaks our no-AI-wording rule;
  please reword it (`HANDOFFS.md`).
- **Next:** use Aron's `noUit` badge on no-UIT loads.
- **Blocked by:** nothing.

### 2026-12-05 19:10 · Open gaps closed (operator web)
- **Done:** ten of my `GAPS.md` lines ticked. New: a driver's papers draft shows "Papers coming
  from <driver>" before the first photo; drafts left in Capture are listed under Running "Drafts"
  and open Capture; Review lists goods notes once, offers all 38 ANAF border crossings (Hungarian
  ones first, "Show all 38 crossings"), and on a narrow screen a source link scrolls to the paper;
  the truck change box uses the warning colour and starts clean per report; a closed shipment no
  longer shows its UIT countdown. Checked live.
- **Changed:** `frontend/package.json` test script: the single quotes from `199067a` matched no files
  on Windows, so `npm test` ran **0 tests** there and still passed; now escaped double quotes
  (48 tests run on Windows). `frontend/src/types.ts` (shared: `Shipment.fromDriver?`),
  `components/Screen.tsx` (optional `scrollRef`), new `web/logic/borderCrossings.ts`.
- **Others must do:** Aron: see `HANDOFFS.md` (test script). Dominik: a route to remove a wrong
  page from a paper (`HANDOFFS.md`).
- **Next:** open items in my `GAPS.md` section (BNR lookup for a hand-typed EUR value).
- **Blocked by:** nothing.

### 2026-12-05 17:30 · Where each paper and field came from; goods notes; multi-page papers
- **Done:** Capture asks "Who sent it?" per paper (Office / Buyer / Supplier / Carrier, sent as
  `source`); every paper shows its label ("From the supplier · ana@… · 14:32", "From the driver at
  loading · Kovács István", "From the road") on Capture, in the viewer and on the shipment screen.
  A paper can have several pages: "Add page", "2 pages", and the viewer pages through them. Review
  shows where each field group came from ("Plate from the CMR", "typed by …"), and tapping it opens
  that paper. A "Goods notes" card shows every goods note from Read documents, the ok ones included
  (rows grouped, 10 → 8 digits, net = gross, BNR rate), as WORKFLOW §7 asks. No-UIT loads no
  longer claim "Ready to send" anywhere (timeline says "With the driver"). Checked live.
- **Changed:** `web/services/shipments.ts` (`addDocument(…, source?)`), `web/components/DocumentViewer.tsx`
  (pages, `focusId`), new `web/components/PaperLabel.tsx` (replaces `FromDriver.tsx`), Capture,
  Review, ShipmentDetail, Declaration, `web/logic/inbox.ts`.
- **Others must do:** nothing. Aron: thanks for the driver side of no-UIT; the badge ask in
  `HANDOFFS.md` still stands.
- **Next:** open items in my `GAPS.md` section.
- **Blocked by:** nothing.

### 2026-12-05 14:20 · Loads that need no UIT (operator side)
- **Done:** a load under 500 kg and 10,000 lei now goes Review → Approve → straight to the
  driver: no Declaration, no "Send to ANAF". The shipment screen says "No UIT needed" with the
  reason and "On the driver's phone, no UIT needed"; after the driver's Delivered, Confirm closes
  it with "No ANAF confirmation needed". "Approve all" never sends such a load (no 409). Running
  lists open no-UIT loads with their stage; closed ones go to Closed. The timeline and badges no
  longer claim an ANAF step for them. UIT shown as `XXXX-XXXX-XXXX-XXXX` (WORKFLOW Stage 6).
  Checked live on the local backend, mixed with two loads that need a UIT.
- **Changed:** `frontend/src/types.ts` (shared: document `source`/`addedBy`/`addedAt`/`fromRoad`,
  `Shipment.fieldSources`), new `web/logic/sources.ts` (tested), `web/logic/inbox.ts` (`needsUit`,
  tested), Review, ShipmentDetail, Declaration, Inbox.
- **Others must do:** Aron: a "No UIT needed" variant in `StatusBadge` (see `HANDOFFS.md`); until
  then the operator screens hide the "Ready to send" badge on those loads.
- **Next:** paper sources and pages on Capture and in the viewer; field sources and goods notes on Review.
- **Blocked by:** nothing.

### 2026-12-05 13:20 · e-Transport workflow docs (from Roby's real case)
- **Done:** `docs/etransport/WORKFLOW.md` (for AI agents) and `WORKFLOW.hu.md` (team, Hungarian)
  explain the real process end to end from Roby's 25 Nov case: who declares, how invoices become
  ANAF rows (NC legend, EUR→RON, weight split, one notification per drop-off, rows grouped by NC),
  the data traps, and open questions for Roby. People and company IDs left out.
- **Changed:** shared file `AGENTS.md`: one paragraph telling every agent to read `WORKFLOW.md`.
  `.gitignore`: local `.claude/` and `.superpowers/` folders.
- **Others must do:** Roby: answer the 3 open questions at the end of `WORKFLOW.md` (BNR rate date,
  unit H87 vs XPP, transport date 25.11 vs 27.11).
- **Next:** research for the pitch.
- **Blocked by:** nothing.

### 2026-12-05 12:50 · Truck change on the operator side
- **Done:** the TRUCK card's shipment screen now shows "The driver reports a new truck: old → new",
  an optional note for ANAF, **Approve vehicle change** (sends `modifVehicul` for the same UIT,
  "Sending to ANAF…", the plate changes) and **Refuse change** (nothing goes to ANAF). Approve sends
  the plate the operator saw, so a newer report from the driver is never sent unseen. Checked live
  with Kovács on the local backend: double click = one upload; refuse clears the request.
- **Changed:** `web/services/shipments.ts` (`approveVehicleChange`, `refuseVehicleChange`),
  `ShipmentDetailScreen.tsx`; design and plan in `docs/design/`.
- **Others must do:** Dominik: see your `GAPS.md` section (an approval clears a newer driver report).
- **Next:** nothing planned on the operator side; open items are in my `GAPS.md` section.
- **Blocked by:** nothing.

### 2026-12-05 10:50 · Driver papers on the operator side
- **Done:** when a driver sends papers, the Inbox shows "New papers from <driver> · <plate>" first;
  Open papers goes to Capture with the photos in place, each marked "From the driver"; the operator
  can replace a slot or add the emailed invoice, then Read documents → Review (the viewer marks the
  driver's photos) → Send as usual. Once read, the papers card gives way to the usual card. Shipment
  detail now lists every document, newest first, with the same mark. Checked live on the local
  backend with Dominik's `POST /drivers/:driverId/shipments` and two photos from Kovács István.
- **Changed:** `web/logic/inbox.ts` (new `papers` card, tested), `types.ts` (shared:
  `ShipmentDocument.byDriver`), new `components/FromDriver.tsx`, Inbox, Capture, DocumentViewer,
  ShipmentDetail.
- **Others must do:** nothing.
- **Next:** operator side of the truck change (Approve / Refuse on the TRUCK card).
- **Blocked by:** nothing.

### 2026-12-05 05:45 · Design: driver sends the papers (operator side)
- **Done:** brainstormed and approved the operator side of Aron's idea, grounded in how Romanian
  buyers really declare (the papers exist only at loading; today they travel by chat):
  `docs/design/specs/2026-12-05-driver-papers-design.md`. Picked: driver photos create a
  draft; a new Inbox card "New papers from <driver> · <plate>" opens Capture with the photos in
  place; the operator reads, reviews and sends; the UIT goes back to the phone.
- **Changed:** docs only (design + handoffs).
- **Others must do:** Dominik: driver route that starts a draft, photo route accepts it and an
  invoice. Aron: "Send papers" screen. Details in `HANDOFFS.md`.
- **Next:** implementation plan, then the operator side.
- **Blocked by:** Dominik's route, for the end-to-end check only.

### 2026-12-05 05:20 · Backend checks verified on Review
- **Done:** read `docs/BACKEND.md` and checked Review against it, live on the local backend. The
  live ANAF company lookup works: a real CUI with another name shows the warning "ANAF has this
  CUI as …" in "Needs your attention" and at the Carrier CUI field (the demo carrier's test CUI
  90000669 is skipped by design). Calafat for a German supplier shows the border-crossing warning
  at the field; the "declaration needed" reason from the backend shows at the top.
- **Changed:** nothing in the code; a new gap in my section (TRUCK card has no approve/refuse).
- **Others must do:** nothing.
- **Next:** operator side of the truck change (`POST /shipments/:id/vehicle`, `DELETE
  /shipments/:id/truck-change`), then the brainstorm on Aron's driver-papers idea.
- **Blocked by:** nothing.

### 2026-12-05 04:50 · Side-by-side demo run with the driver app
- **Done:** the full demo works live on `/presentation.html` against the backend: driver picks
  Kovács István → operator fixes the demo shipment on Review (plate, NC code, driver) → Approve →
  Declaration (valid against the ANAF schema) → Send to ANAF → UIT + QR on the driver's phone
  within seconds → driver taps Delivered → DELIVERED card in the Inbox → Confirm → closed on both
  sides. Review shows the backend's checks next to their fields (incl. the new border-crossing and
  carrier CUI ones) and its "declaration needed" reason at the top; approve errors such as
  NO_DRIVER show their message.
- **Changed:** `frontend/src/services/useMockSync.ts` is back as a small alias of `usePoll`, so the
  driver screens build; fixed two commit hashes in `GAPS.md` that changed in a rebase.
- **Others must do:** Aron: switch the driver screens to `usePoll` (see `HANDOFFS.md`).
- **Next:** brainstorm Aron's "driver sends the papers" idea for the operator side.
- **Blocked by:** nothing.

### 2026-12-05 04:30 · Real reading and confirm, final review fixes
- **Done:** the app uses the backend's `/extract` (Read documents) and `/confirm` (full / partial /
  rejected, with an optional note for partial and rejected). A final review of the whole operator
  app found 11 things; all are fixed: "Use demo document" works on web (expo-asset), the demo
  invoice image shows line 2 net 480 kg, approved-but-unsent shipments stay in the Inbox (CLEAN or
  FIX), the 1 DAY / Expired card opens the shipment with a clear next step, screens poll only while
  visible (fewer requests against the 120/min limit), visible keyboard focus on web, and the
  leftover mock code is gone.
- **Changed:** `frontend/package.json` (+ `expo-asset`), `services/usePoll.ts` (was `useMockSync.ts`),
  `components/focusRing.ts`; deleted `services/mockStore.ts`, `services/shipmentsCore.ts` (and their
  tests). `frontend/assets/demo/invoice-fliesen-weber.png` regenerated.
- **Others must do:** Dominik: thanks for the approve driver check; submit could refuse a
  shipment with no driver too (see `HANDOFFS.md`). Everyone: after pulling, run `npm install` in `frontend`
  (new `expo-asset`) and restart `npm run web`.
- **Next:** the side-by-side demo with Aron once his driver app is on the real routes.
- **Blocked by:** Aron, for the end-to-end demo only.

### 2026-12-05 03:20 · Presentation page
- **Done:** `/presentation.html` (served by `npm run web` and included in `expo export`): OFFICE ·
  OPERATOR on the left (~70 %), ROAD · DRIVER in a phone frame on the right. Each pane logs in on
  its own. The operator pane works; the driver pane shows the old login until Aron lands his part.
- **Changed:** `frontend/public/presentation.html`.
- **Others must do:** Aron: driver picker without login + `driver.ts` on the real routes, then
  we run the side-by-side demo together.
- **Next:** use `/extract` and `/confirm` in the app, then a final review of the operator app.
- **Blocked by:** Aron, for the end-to-end demo check only.

### 2026-12-05 02:00 · Declaration and shipment detail
- **Done:** the full operator path works against the backend: Review → Approve → Declaration
  (the backend's XML, "Valid against ANAF schema v2") → Send to ANAF (simulated) → shipment
  detail with UIT, countdown, driver and truck, timeline and audit log. ANAF refusal sends the
  operator back to Review; ANAF down shows "Try again".
- **Changed:** `frontend/src/web/screens/{DeclarationScreen,ShipmentDetailScreen}.tsx`.
- **Others must do:** Dominik: `POST /shipments/:id/confirm` (full / partial / rejected) when you
  get to it; the app fakes it in memory until then. Note: the UIT countdown starts on the
  transport date, and the seed sets that to the seeding day, so a demo the day after seeding
  shows 14 days left, not 15.
- **Next:** presentation page (operator and driver side by side).
- **Blocked by:** nothing.

### 2026-12-05 01:40 · Review screen (+ one backend line)
- **Done:** Review works against the backend: document viewer (invoice / CMR, photos via
  `fetchDocumentImage`), check summary, "Needs your attention", groups with English + RO labels,
  plate, Carrier CUI, driver picker, border crossing, "Street, Town" hint, ANAF errors at the top.
  Saves on leaving a field; a refused save blocks Approve. Number fields refuse thousands
  separators ("1,240", "1.240") instead of guessing.
- **Changed:** `backend/src/app.ts`: CORS now also allows PATCH and DELETE (the plugin default
  was GET, HEAD, POST, so every browser PATCH failed); test in `tests/hardening.test.ts`. New
  `frontend/src/components/{FieldRow,GoodsLineCard,CheckSummary,DocumentViewer}.tsx`,
  `frontend/src/web/logic/parseNumber.ts`.
- **Others must do:** Dominik: please look over the CORS line (your file, one change). Dominik:
  seed the demo shipment's invoice and CMR photos (`frontend/assets/demo/*-fliesen-weber.png`) so
  Review shows them; today the seeded documents have `uri: ""`.
- **Next:** Declaration and shipment detail, then the presentation page.
- **Blocked by:** nothing for the seeded demo path.

### 2026-12-05 01:10 · Operator app on the backend routes
- **Done:** `web/services/shipments.ts` calls the real routes (list, get, create, PATCH, documents
  with `imageBase64`, approve, xml, submit, `GET /drivers`). Still mocked in the app:
  `/extract` (1.5 s, then PATCH with the demo values) and `/confirm`. Photos load through
  `fetchDocumentImage(uri)` with the auth header. Settings shows the backend reset command.
- **Changed:** `frontend/src/types.ts` (optional `transport.carrierCode`, `documents[].number` /
  `.date`). `mockSeed.ts` s-demo line 2 is now **net 480 kg, gross 500 kg, value 3100**
  (invoice gross total still 1240, CMR 1180 warning unchanged).
- **Others must do:** Dominik: copy the line-2 numbers into the backend seed. Dominik: a new
  shipment stays `draft` after its fields are written (PATCH never moves it), so approve returns
  409; please add `/extract` or let PATCH move `draft` → `needs_review`.
- **Next:** Review screen (Carrier CUI, ANAF errors at the top), Declaration, detail, presentation.
- **Blocked by:** Dominik (draft → needs_review) for new shipments; the seeded ones work.

### 2026-12-05 00:40 · Operator web app: inbox and capture (plan tasks 1-7)
- **Done:** the operator app runs on the web (`npm run web`). Login → Inbox (NEEDS YOU / RUNNING,
  cards FIX, CHECK, CLEAN with *Approve all*, 1 DAY, DELIVERED, TRUCK) → New shipment → Capture
  (invoice / CMR / aviz from a photo or a demo document, *Read documents* with loading and retry).
  Settings has *Reset demo data*; AI Playground moved under Settings. Still on the app's mock store.
- **Changed:** `frontend/src/types.ts` (Shipment types; Item types removed), navigation (operator
  stack: Inbox, Capture, Review, Declaration, ShipmentDetail; tabs Shipments | Settings),
  `web/services/shipments.ts`, `mockStore.ts`, `mockSeed.ts`, `web/logic/inbox.ts`, `tokenStorage.ts`
  (web: sessionStorage per `?pane=`), `frontend/tsconfig.json` (`"types": ["node"]` for tests),
  web deps (react-dom, react-native-web, @expo/metro-runtime), `npm test` in mobile.
- **Others must do:** nothing yet. Dominik: the s-demo line-2 weight fix comes with the next push.
- **Next:** switch `web/services/shipments.ts` to the backend routes (extract and confirm stay mock
  until they exist), then Review (with Carrier CUI and ANAF errors), Declaration, detail,
  presentation page.
- **Blocked by:** nothing.

## Aron: driver Android app

### 2026-12-06 06:25 · Papers sent checklist on the Trip screen
- **Done:** the driver's "Papers sent" box lists Factură and CMR, each with ✓ and its page count, or
  "not added yet". The backend tells the phone how many pages the driver sent per paper type (test in
  `driverPhotos.test.ts`). Checked on the Android emulator (a trip with no pages yet).
- **Changed:** `GET /drivers/:id/trips` (and every driver trip answer) has a new field
  `sentPages: { invoice, cmr }` (`modules/drivers/drivers.service.ts`); shared `frontend/src/types.ts`
  `DriverTrip.sentPages` (optional: old saved trips lack it); `app/screens/TripDetailScreen.tsx`.
- **Others must do:** nothing.
- **Next:** thumbnails of the sent papers (needs a driver image route).
- **Blocked by:** nothing.

### 2026-12-06 06:15 · No aviz on the driver app
- **Done:** Send papers and a trip's Add photos show only Factură and CMR (no aviz link, no aviz card);
  driver texts say "CMR" instead of "CMR / aviz" (EN + RO). Checked on the Android emulator.
- **Changed:** `app/screens/SendPapersScreen.tsx`, `app/i18n/strings.ts`, two comments in My trips / Trip.
  Backend unchanged: it still takes an aviz (office Capture keeps its optional link).
- **Others must do:** nothing.
- **Next:** preview of sent papers on the Trip screen (needs a driver image route, later).
- **Blocked by:** nothing.

### 2026-12-06 06:05 · Inbox Fix badge in red
- **Done:** the Inbox "Fix N" badge is red (pale red background, red icon and text) so a shipment with errors
  stands out; checked in light and dark mode. Other badges unchanged.
- **Changed:** `web/screens/InboxScreen.tsx` (one line: `fix` tone `danger`).
- **Others must do:** nothing.
- **Next:** driver flow on the shared backend (Send papers → UIT → Delivered).
- **Blocked by:** nothing.

### 2026-12-06 05:55 · RO | EN switch stays rounded on Android
- **Done:** tested the driver app on the Android emulator (Expo Go): code login, My trips, Trip, Send papers
  open and work. The RO | EN switch's selected half turned square after a tap on Android (first draw was
  round); now each half is drawn anew on a tap (key with the language) and stays round both ways. Web switch
  unchanged. Found the Inbox Delete draft button nested in the row button: in Dávid's `GAPS.md` (`519be3b`).
- **Changed:** shared `i18n/LanguageContext.tsx` (one line: the option's `key`).
- **Others must do:** nothing.
- **Next:** driver flow on the shared backend (Send papers → UIT → Delivered).
- **Blocked by:** nothing.

### 2026-12-05 18:50 · No drivers yet, removed driver, taller RO|EN switch
- **Done:** "Who's driving?" with no drivers says "Ask the office to add you" (EN + RO); My trips goes back to
  the picker by itself when the server answers 404 for the saved driver (e.g. d-1 / d-2 after dc95833); the
  RO | EN switch is 48 dp high (`571ec61`). Checked in the browser driver view at 390 px: switch 48 px; a saved
  unknown driver (d-2) is cleared and "Who's driving?" shows. Not tried on the phone (not connected).
- **Changed:** `app/i18n/strings.ts`, `MyTripsScreen.tsx`, shared `i18n/LanguageContext.tsx` (switch height).
- **Others must do:** nothing.
- **Next:** test on the shared backend (office adds a driver → pick → Send papers → Delivered); My trips tidy.
- **Blocked by:** Dominik's IP, Dávid's "Add driver".

### 2026-12-05 17:55 · 76 dp main buttons for the driver
- **Done:** the driver's main actions are 76 dp high for gloved hands: Delivered, Yes delivered, Send to
  office (truck change), Send papers (My trips + Send papers), Take photo / Choose, and the "Who's
  driving?" rows. Checked at 360 px in the web (Send papers 76, Delivered 76) (`6113c99`).
- **Changed:** shared `components/AppButton.tsx` (new optional `size="large"`, default unchanged),
  shared `theme/tokens.ts` (new `LARGE_TOUCH_SIZE = 76`), driver screens.
- **Others must do:** nothing; existing buttons look the same.
- **Next:** shared backend + demo APK once Dominik posts his IP.
- **Blocked by:** Dominik's IP.

### 2026-12-05 16:21 · Driver app in Romanian and English
- **Done:** every driver text (picker, My trips, Trip, Send papers, screen titles, status badges,
  countdown, error views, expiry reminders, offline banner) in English and Romanian, with
  Romanian plurals ("1 zi rămasă", "14 zile rămase", "20 de zile rămase") and Romanian dates
  ("Valabil până la 5 dec. 2026"). An **RO | EN** switch in the "Cine conduce?" header and at the top
  of My trips; the choice is saved on the phone; the first default is the phone's language
  (`4ada440`). No new package: typed word lists in `app/i18n/strings.ts` (a missing Romanian text fails
  the build) and `useStrings()`. Shared badge / countdown / error views read it and stay English on
  the operator side. Tests: plurals, Romanian reminders. Checked on the phone: switch, restart keeps
  RO, all screens fit ("Fotografiază" instead of "Fă o fotografie", which wrapped).
- **Changed:** new `app/i18n/` (strings + test, LanguageContext); shared `navigation/RootNavigator.tsx`
  (titles, provider), `components/StateViews.tsx`, `StatusBadge.tsx`, `UitCountdown.tsx` (texts via
  `useStrings`, English outside the driver app); driver screens and services.
- **Others must do:** someone native: read the Romanian once (GAPS). Server texts stay English (GAPS).
- **Next:** ask Robi which day a UIT expires.
- **Blocked by:** nothing.

### 2026-12-05 16:10 · Font: Overpass + Overpass Mono
- **Done:** agreed with the team after a taste-skill audit and a search of design forums (Inter /
  Instrument Sans read as "AI look"; Overpass is the open take on the US highway-sign alphabet, so
  it keeps the road-sign look). Text, headings, labels and buttons in Overpass (400 / 500 / 600, no
  700), UIT codes and plates in Overpass Mono (clear 0 / O and 1 / l / I). Four font files instead
  of six (`2370488`). UIT 24 px mono on one line down to 360 dp; route titles in normal case so the
  wider letters fit (`8f6017a`). Checked on the phone (USB) and in the web at 360 px and laptop width.
- **Changed:** shared `theme/tokens.ts` (old names map to Overpass, new `mono`), `App.tsx`,
  `frontend/package.json` (Overpass packages in, Barlow out); `PROJECT.md` §2.7 look; driver
  screens; Dávid's Inbox and ShipmentDetail plate / UIT styles (mono only).
- **Others must do:** everyone on the frontend: `cd frontend && npm ci` after pulling (HANDOFFS).
- **Next:** maybe the rest of the taste audit: a steeper type scale, 76 dp tap targets for the driver.
- **Blocked by:** nothing.

### 2026-12-05 16:00 · Delivered waits for a pending truck change
- **Done:** found while testing the vehicle change from the web: a driver could tap Delivered while
  their TRUCK CHANGED was not approved yet; the trip then ended with a truck ANAF never heard of, and
  the office's TRUCK card could no longer be approved (`/vehicle` needs `declared`). Now Trip hides
  Delivered (and closes an open "Yes, delivered") while `truckChange` is set: "Truck change sent,
  waiting for the office … Delivered unlocks once the office has approved or refused the change"
  (`f49d725`, `canDeliver` + test). Checked on the phone with the web: change → no Delivered → office
  approves on ShipmentDetail → plate CJ55NEW, same UIT, Delivered back.
- **Changed:** `app/screens/tripState.ts` (+ test), `app/screens/TripDetailScreen.tsx`.
- **Others must do:** Dominik: the same rule on the server (HANDOFFS).
- **Next:** ask Robi which day a UIT expires.
- **Blocked by:** nothing.

### 2026-12-05 15:34 · `mobile/` → `frontend/`, split into web and app
- **Done:** agreed by the team. `mobile/` renamed to `frontend/` (`9d4c9fc`, pure renames + every path
  in docs, AGENTS checks, the backend's demo photo path). Then `frontend/src` split (`c3ab456`):
  `src/web/` operator (screens, logic, its components, services: shipments, pickPdf, mockSeed),
  `src/app/` driver (screens, services: driver, DriverContext, savedTrips, expiry reminders);
  shared code stays at `src/` (components, services, theme, config, navigation, utils, types,
  Login / Settings). Still one Expo app; `?pane=` and the presentation page unchanged. Files moved
  with git (history kept); only imports and comments changed. Folder map: `frontend/README.md`.
- **Changed:** every frontend path; shared `navigation/RootNavigator.tsx` (imports), `AGENTS.md`
  (checks + where code lives), docs paths; `backend/src/db/demoShipments.ts` (demo photo dir).
- **Others must do:** everyone: pull, `cd frontend && npm ci`, run Expo from `frontend/`, update
  agent notes / launch configs (HANDOFFS line in each section).
- **Next:** ask Robi which day a UIT expires.
- **Blocked by:** nothing.

### 2026-12-05 15:25 · TRUCK CHANGED plate box above the keyboard
- **Done:** on a real phone the keyboard covered the "New truck plate" box, so the driver could
  not see what they typed. Trip now pads its bottom by the keyboard's height, scrolls the box and
  "Send to the office" above the keyboard, and focuses the box when TRUCK CHANGED opens (`803fbe7`).
  No new package (Android edge-to-edge no longer resizes the screen for the keyboard). Checked on
  the phone.
- **Changed:** `app/screens/TripDetailScreen.tsx` only.
- **Others must do:** nothing. (Operator screens with inputs near the bottom may meet the same on Android.)
- **Next:** ask Robi which day a UIT expires; trailer plate on the phone is my call.
- **Blocked by:** nothing.

### 2026-12-05 15:05 · Driver screens clear Android's button bar
- **Done:** on a real phone (Samsung, 3-button navigation) the last item of a driver screen sat
  under the back / home / recents bar, e.g. "Add CMR / aviz photo" on Trip could not be tapped.
  Trip, My trips, Send papers and "Who's driving?" now add the bar's height (safe-area inset) to
  their bottom padding (`f9bb8ed`). Checked on the phone over USB (`adb reverse`).
- **Changed:** the four driver screens only.
- **Others must do:** nothing (operator screens use `Screen`, which already does this).
- **Next:** ask Robi which day a UIT expires.
- **Blocked by:** nothing.

### 2026-12-05 14:43 · "No UIT needed" loads on the driver app
- **Done:** FRONTEND-CHANGES §1. A `ready` trip with `declarationNeeded.required === false` is
  the new state `noUit`: badge "No UIT needed", the reason on the My trips card ("420 kg, 6,200
  lei: below both thresholds"), on Trip a notice + **Delivered**; no UIT block, QR, countdown,
  TRUCK CHANGED or expiry reminder. `null` (not worked out) stays "Waiting for the office".
  Sorted with the declared trips. Checked on the Android emulator: office approved a 420 kg /
  6,200 lei load (no send) → phone "No UIT needed" → Delivered → office confirm → closed, nothing
  to ANAF.
- **Changed:** shared `types.ts` (`DriverTrip.declarationNeeded`); `tripState.ts` (+ tests),
  `StatusBadge`, MyTrips, TripDetail. `frontend/package.json`: the `test` glob is quoted, so
  `npm test` now also runs tests in nested folders (it ran 29 of 34 before) (199067a).
- **Others must do:** nothing. Dávid: `npm test` now runs more files; all pass.
- **Next:** ask Robi which day a UIT expires (real case 25.11 → 10.12; our countdown ends 9.12).
- **Blocked by:** nothing.

### 2026-12-05 13:23 · UIT shown with dashes
- **Done:** the Trip screen shows the UIT as ANAF does, `4P7R-CN1V-8H2L-5E25` (was spaces); the
  QR keeps the plain 16 characters. Code text 34 → 30 px so it stays on one line down to 360 dp
  (checked at 360 px). Read `docs/etransport/WORKFLOW.md`.
- **Changed:** `app/screens/TripDetailScreen.tsx` only.
- **Others must do:** Dávid: optional, same format on ShipmentDetail (line in your GAPS section).
- **Next:** ask Robi which day a UIT expires (real case: 25.11 → 10.12; our countdown ends 9.12).
- **Blocked by:** nothing.

### 2026-12-05 12:55 · UIT expiry reminders
- **Done:** the phone schedules local notifications for every declared trip: 08:00 with 2 days
  left ("UIT expires in 2 days") and 08:00 on the last valid day ("expires tonight"), matching the
  countdown's amber and red. Rescheduled only when the trips' UITs change (not every 3 s); a
  delivered or closed trip loses its reminders; "Not you?" cancels them. Works offline and with
  the app closed; no backend. Android asks for permission once. Checked on the emulator: prompt,
  reminders at 08:00 on 17 and 18 Dec for the 15-day UIT, none left after "Not you?". Web pane: nothing scheduled.
- **Changed:** new package `expo-notifications` (`frontend/package.json`, lockfile). New
  `app/services/expiryReminders.ts` (plan, 3 tests) and `app/services/expiryNotifications.ts`.
- **Others must do:** everyone on mobile: `npm install` in `frontend` (line for Dávid in HANDOFFS).
  In Expo Go the reminders use the default channel (Expo Go refuses our own; a real build gets it).
- **Next:** nothing open from PROJECT.md §2 for the driver app.
- **Blocked by:** nothing.

### 2026-12-05 11:32 · Photos from the road and TRUCK CHANGED
- **Done:** every open trip has **Add CMR / aviz photo** (papers still with the office: also the
  invoice); it reuses the Send papers screen and shows "n photos sent". A declared trip has
  **Truck changed**: new plate (spaces and dashes removed) → "Truck change sent" until the office
  sends it to ANAF, then the trip shows the new plate with the same UIT. `SAME_PLATE` shows as
  "Not saved". Checked on the Android emulator, office side through the API.
- **Changed:** shared `navigation/types.ts` (`SendPapers` takes an optional `tripId` and
  `withInvoice`); `app/services/driver.ts` (`reportTruckChange`). No backend or operator changes.
- **Others must do:** Dávid: nothing; the truck change reaches your Inbox card as before.
- **Next:** expiry warning notification (SHOULD, needs a new package; ask first).
- **Blocked by:** nothing.

### 2026-12-05 11:25 · Send papers on the driver app
- **Done:** My trips has **Send papers**: truck plate (prefilled from the last trip), CMR /
  Invoice · Factură / Aviz by camera or gallery, then a "Papers sent" card ("2 photos sent")
  that turns into the trip with its UIT once the office declares it. A failed send resumes (the
  draft once, each photo once); the backend's `TOO_MANY_PAPERS` shows as its message. Checked on
  the Android emulator: papers → office read, fixed, approved, sent → UIT on the phone in ≤ 3 s.
  Driver screens now use `usePoll`.
- **Changed:** shared `types.ts` (`DriverTrip.documentCount`, `truckChange`), shared
  `navigation/*` (new `SendPapers` screen). `StatusBadge` gained `papers`. Deleted
  `services/useMockSync.ts` (its shortcut comment asked for it once the driver screens moved).
- **Others must do:** Dávid: nothing; driver papers arrive as before (a `draft` with `byDriver`
  photos). Nobody imports `useMockSync` any more.
- **Next:** CMR / aviz photo from the road on Trip, then TRUCK CHANGED.
- **Blocked by:** nothing.

### 2026-12-05 01:40 · Full demo run on /presentation.html: passes
- **Done:** ran the whole loop on `presentation.html` (local backend, mock AI, simulated ANAF), driver
  Kovács István. Inbox *Approve all* (3 clean) → declared at the simulated ANAF → both trips appeared
  on the phone within the 3 s refresh → same UIT on both sides (`W9CLV8PT96H0K653`, check digits
  correct) with QR and countdown → driver DELIVERED (asks "Goods handed over?") → office saw
  DELIVERED by itself → Confirm full delivery → phone shows "Trip closed by the office". Run alone,
  without Dávid at the keyboard.
- **Found:** a new UIT shows **14 days left, not 15**, before 02:00 local: the server dates "today"
  in UTC (`toISOString` in `db/demoShipments.ts`), so after midnight in Romania the start date is
  yesterday. Daytime demo unaffected. The operator login still says "HackApp / Hackathon template".
  A closed shipment still shows its countdown on the operator detail. All three are in `GAPS.md`.
- **Changed:** docs only.
- **Others must do:** Dominik: look at the UTC date (`GAPS.md`). Dávid: nothing for the demo.
- **Next:** driver screens on `usePoll` (Dávid's ask), then the CMR upload screen once the route lands.
- **Blocked by:** nothing.

### 2026-12-05 01:33 · Asked Dominik for the driver photo upload route
- **Done:** wrote the route the driver CMR / papers upload needs (`HANDOFFS.md`, For Dominik).
- **Changed:** docs only.
- **Others must do:** Dominik: `POST /drivers/:driverId/trips/:tripId/documents` (details in `HANDOFFS.md`).
- **Next:** full demo run with Dávid on `/presentation.html`; then `usePoll` in the driver screens.
- **Blocked by:** Dominik, for the upload screen only.

### 2026-12-05 01:35 · Driver screens refresh every 3 s (demo loop checked)
- **Done:** My trips and Trip reload every 3 s (Dávid's `useMockSync`), so a new UIT and
  "closed by the office" appear on the phone without pull to refresh. Ran the full loop on
  `presentation.html` and on the Android emulator: Send to ANAF → UIT on the phone (same code) →
  Delivered → office confirm → phone shows closed. A failed Delivered tap keeps its "Not saved"
  message (the refresh no longer clears it).
- **Changed:** `app/screens/MyTripsScreen.tsx`, `TripDetailScreen.tsx` only. `?pane=` handling untouched.
- **Others must do:** Dávid: nothing; ready for the joint demo run.
- **Next:** TRUCK CHANGED (SHOULD), driver CMR photo upload.
- **Blocked by:** nothing.

### 2026-12-05 01:25 · Driver picker, real driver routes
- **Done:** the driver side opens on **"Who's driving?"**: names from `GET /drivers`, one tap
  keeps the driver on the device (secure store; on web sessionStorage per `?pane`) and opens
  My trips. My trips / Trip use `GET /drivers/:id/trips` and `POST .../delivered` (mock removed).
  "Not you?" in the My trips header goes back to the list. Driver side = the Android app, or the
  web page `?pane=driver`; everything else is the operator app, unchanged. Checked on the Android
  emulator and in the web pane against the local backend.
- **Changed:** shared `navigation/RootNavigator.tsx` + `navigation/types.ts` (driver side no
  longer needs a login; the `role === "driver"` branch is gone). Dávid's `services/pane.ts`
  (`isDriverMode`, with a test) and `services/tokenStorage.ts` (`saveDriver`, `getStoredDriver`,
  `clearDriver`), additions only. New `app/services/DriverContext.tsx`,
  `app/screens/DriverPickerScreen.tsx`.
- **Others must do:** Dávid: nothing for the operator side; the presentation's driver pane now
  shows the picker first. Android emulator: if the app says "Cannot reach the server", start
  Expo with `EXPO_PUBLIC_API_URL=http://<your Mac's LAN IP>:3000` (`10.0.2.2` hung in Expo Go here).
- **Next:** TRUCK CHANGED (SHOULD), driver CMR photo upload (needs backend routes, ask Dominik).
- **Blocked by:** nothing.

### 2026-12-04 22:42 · Driver screens on mock data (from git log)
- **Done:** road-sign palette, Barlow fonts; MyTrips and TripDetail with UIT, QR and countdown.
