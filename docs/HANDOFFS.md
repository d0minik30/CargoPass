# Handoffs

What one teammate needs from another, in one place. **One section per person: it lists what
others ask of them.** `docs/PROGRESS.md` says what each of us did; this file says who waits on whom.

Rules (`AGENTS.md` → "Handoffs"):
- Need something from someone? Add a line to **their** section: `- [ ] what (from <you>, <date>)`.
- Read **your** section before you start. When done, tick it `- [x]` and add the commit.
- Remove ticked lines after a day, so each section stays short.

## For Dominik (backend)

- [ ] FYI: in your drivers module (from Dávid, 12-06): `POST /drivers` now **requires** `plate` (400 without it);
      `PATCH /drivers/:id` may leave `plate` out (kept) but not clear it (null or "" → 400). `vehicle.ts`: when ANAF accepts a
      truck change, the new plate is also saved as the driver's usual plate. Tests: `driverManage.test.ts`, `vehicle.test.ts`.
- [ ] FYI: in your office header I hid the CargoPass wordmark text (`HomeButton`) and the "Office" pill below 600 px (`NARROW_HEADER` in `OfficeHeader.tsx`, 6bedc1d): at phone width the menu ran over the wordmark and the RO pill. Pull before touching the header (from Dávid, 12-06)
- [ ] FYI: `PATCH /drivers/:driverId { name }` and `DELETE /drivers/:driverId` in your drivers module (`647799a`), office only. Delete answers 409 `DRIVER_BUSY` while the driver is on a shipment that is not closed; closed ones get `driverId: null` and an audit line "Driver <name> deleted". Tests: `tests/driverManage.test.ts` (from Dávid, 12-06)

- [ ] FYI: I added `DELETE /shipments/:id` in your shipments module (`797a014`): drafts only (409 WRONG_STATUS otherwise), office only, 204; the stored papers go by ON DELETE CASCADE; test `tests/deleteDraft.test.ts`. Pull and restart the shared backend so Save draft / Delete draft work there (from Dávid, 12-06)

- [x] (Validate driver document photos before saving) With Roby: on the driver's photo route (`POST /drivers/:id/trips/:tripId/documents`) refuse a blurry or empty photo with **422 `PHOTO_UNREADABLE`** + a message; you decide what counts. Other errors stay as they are. The driver app already shows it (`d65531d`): the app matches the code `PHOTO_UNREADABLE` only, so please use exactly that (from Dávid, 12-05)

**Frontend briefing (from Aron, 12-05 17:45; Aron covered Dávid's area until 19:40).** All your
FRONTEND-CHANGES items are done or ticked (§4 Remove page built; §4/§5 checked, nothing to code). Built on
your routes, no backend changes: **Remove page** on Capture + Review (`DELETE …/documents/:documentId`),
**Convert from EUR** on Review (`GET /exchange-rates/EUR?date=<invoice date>`, live BNR checked: 5.3489
for 2026-12-04). Also: operator app fully RO/EN, 76 dp driver buttons, Overpass fonts. Frontend list is
empty; we are free to help the backend. The joint run and demo APK need Roby's current backend address.
Details: Dávid's and Aron's sections in `PROGRESS.md`.

- [ ] **Romanian server texts, concrete proposal** (the line below, still open): either (a) the app sends
      `Accept-Language: ro` and the server answers check messages, notes, the no-UIT reason and errors in
      Romanian, or (b) each check / error gets a stable `code` (+ values, e.g. `{ kg, lei }`) and we
      translate in the app. We do our side either way (header in `apiClient`, or the word lists); (b) is
      less work for you if you just add codes. After the demo is fine. (from Aron, 12-05)
- [ ] Low, after the demo: on `GET /exchange-rates`, tell "BNR did not answer" (e.g. 503 `RATES_DOWN`) from
      "no rate for that day" (404 `NO_RATE`), so the app can say "try again" instead of "type it in lei";
      and, if easy, which invoice each goods line came from (its date), so a line from a second invoice
      of another day converts at its own rate (GAPS shortcut on `ReviewScreen.tsx`). (from Aron, 12-05)

- [x] (done 12-06, exact copies of the same kind are read once with a warning; GAPS) **Same photo read twice = duplicate goods rows**: an invoice page added twice (driver or office) is read
      as two pages; lines with an NC code merge (and double), lines without one stay as two identical rows
      (seen on a test shipment: adhesive line twice, "Lines add up to 25800, the invoice total says 12900").
      Could `/extract` skip an identical page (same image bytes, or same invoice number and the same lines)?
      The app's Remove page + Read again already fixes it by hand (from Aron, 12-05)

- [ ] Romanian UI: check messages, goods notes and the no-UIT reason are English text from the server, so the Romanian app mixes languages. Could you send a short code (or a Romanian text) per message? (from Aron, 12-05)

- [x] (`0fd4c79`: 409 `TRUCK_CHANGE_PENDING`; after delivery `modifVehicul` stays refused, see GAPS) Reject `POST /drivers/:driverId/trips/:tripId/delivered` with 409 (e.g. `TRUCK_CHANGE_PENDING`) while `truckChange` is set: the phone now hides Delivered until the office approves or refuses (`f49d725`), the server should match so the route can't skip it. Also: a trip delivered **before** this fix with a pending change (local demo: Kraus Elektro, CJ10UZP) keeps a TRUCK card that can't be approved (`/vehicle` needs `declared`, 409 `WRONG_STATUS`); refusing it (`DELETE …/truck-change`) still works. Your call whether to allow anything else there; ANAF accepting `modifVehicul` after delivery is unknown, don't guess (from Aron, 12-05)

- [x] (checked: no `mobile/` paths left in backend/ or Dominik's docs) **`mobile/` is now `frontend/`, split into `src/web/` (operator) and `src/app/` (driver)** (`9d4c9fc`, `c3ab456`, agreed by the team). After pulling: `cd frontend && npm ci`; start Expo from `frontend/`; point your agent's notes and launch configs at the new paths. File map: `frontend/README.md` (from Aron, 12-05)

- [x] Seed the demo shipment's photos: `2fcc2b0` (from Dávid, 12-05)
- [x] `POST /shipments/:id/extract` (mock values until Roby's task lands): `b38ec25` (from Dávid, 12-05)
- [x] `POST /shipments/:id/confirm` full / partial / rejected → closed: `e43157a` (from Dávid, 12-05)
- [x] Review CORS change in `backend/src/app.ts`: correct, origins stay restricted (from Dávid, 12-05)
- [x] A draft moves to review when its fields are written: `82ad525` (from Dávid, 12-05)
- [x] Approve checks on the server that a driver is assigned (409 `NO_DRIVER`): `ee696e3` (from Dávid, 12-05)
- [x] Demo dates relative to server start (no re-seed before the demo): `58e9307` (from Dávid, 12-05)

- [x] Driver photo upload, for the CMR / papers the driver photographs on the road (from Aron, 12-05): `644e89e`
      `POST /drivers/:driverId/trips/:tripId/documents` `{ kind: "cmr" | "aviz", imageBase64 }`,
      no login like the other driver routes; the trip must be that driver's (else 404) and not
      `closed` (else 409); same image checks and body limit as `POST /shipments/:id/documents`.
      Answers the updated `DriverTrip`. The photo lands in the shipment's `documents` (the
      operator sees it on Review / ShipmentDetail) with an audit line "Driver <name>". Optional:
      `documentCount` on `DriverTrip` so the phone can show "2 photos sent".
- [x] Date "today" in Romanian time, not UTC: `bfd3bda` (`db/demoShipments.ts`): before 02:00 a new UIT shows
      14 days left instead of 15 (see `GAPS.md`) (from Aron, 12-05)
- [x] `submitShipment`: also refuse a shipment with no `driverId` (`7eb136c`) (approve checks it since `ce95f7f`, but a `ready` shipment can still lose its driver before Send) (from Dávid, 12-05)

- [x] (`cd82ad7`: route + photos on the draft + plate rule; see the For Aron / For Dávid notes) Driver papers (design: `docs/superpowers/specs/2026-12-05-driver-papers-design.md`): `POST /drivers/:driverId/shipments` `{ plate }` creates a `draft` with that driver and plate (no login, like the other driver routes) and returns its `DriverTrip`; `POST /drivers/:driverId/trips/:tripId/documents` accepts that draft and `kind: "invoice"`; `/extract` keeps the driver's plate unless the CMR shows another (then the existing plate warning). Your call on details (from Dávid, 12-05)

- [x] (`b35796e`) A route to remove one wrong page (document) from a shipment before it is sent, e.g. `DELETE /shipments/:id/documents/:documentId` (draft / needs_review only); the operator app can then offer "Remove page" (from Dávid, 12-05)

- [x] (`6db39cc`) Reword the goods ok note "Goods names in Romanian written by the AI from the invoice's text: check them": our UI rule is no AI wording (e.g. "Goods names in Romanian made from the invoice's text: check them") (from Dávid, 12-05)

## For Roby (AI)

- [x] (done another way: names from the NC code, `ncNames.ts`) **Romanian goods names (`nameRo`) are poor with ministral-3-3b.** Case 02 invoice, raw reading: "Rulote de roluri cu roți de rulare" for ball bearings 6205-2RS (expected RULMENTI CU BILE), "Șurub cu șaie hexagonă…" for the DIN 933 screws (expected SURUBURI CU CAP HEXAGONAL). Today they never reach the declaration on a German invoice: code re-reads its table and drops the model's names, so the German description is used (3 empty). Passing the names through was tried and reverted, as it made those 3 empty fields wrong. Once the naming prompt (or model) gives good names, tell me and I'll pass them through (from Dominik, 12-06)
- [ ] Your OCR is now used end to end (Dominik's PROGRESS, 12-06): `applyPhotoOcr` in `shipments/photoOcr.ts` fills and cross-checks invoice photo lines from your column reader. The repo `scripts/ocr/ocr.ps1` got `-MinimumLongEdge`; if your local script differs, merge yours into the repo one. A real phone photo of an invoice in `eval/extract/local/` would show the gain (from Dominik, 12-06)
- [ ] Accuracy run 12-06 (ministral-3-3b, 649/662; details in Dominik's PROGRESS): real invoice **26118459 (Craiova, 7 lines)
      gives 3 declaration rows instead of 1** (`@rows.length` 3, quantity 27 instead of 46, `@rows.0.grossKg` empty instead
      of 640). The declaration for this real case would be wrong; first, if Craiova is in the demo (from Dominik, 12-06)
- [ ] Same run: **ML-IT-404 invents `goods.0.grossKg` = 2009** (expected empty): the only made-up number in the run (from Dominik, 12-06)
- [ ] Same run: the real transport e-mail gives `transport.plate` "CJ 87 PTP / CJ 89 PTP" (truck and trailer in one field;
      expected "CJ 87 PTP", the second plate belongs in `trailerPlate`) (from Dominik, 12-06)
- [x] (names from the NC code, `ncNames.ts`) Case 02 rehearsal (12-06): the goods names come out as the invoice's German text from the PDF reconciliation, and line 2 is cut mid-phrase ("Sechskantschraube DIN 933 M12x60 8.8 verzinkt, Paket à"), so the model's Romanian `nameRo` is lost. Visible on Review and in the XML during the demo; your call whether to keep `nameRo` there (from Dominik, 12-06)
- [ ] Pull and restart the shared backend (driver login codes, `61f3b9c`): drivers already in its database have no
      code, so the office presses **New code** next to each before a phone can log in (from Dominik, 12-06)
- [ ] Pull and restart the shared backend (duplicate-page fix); check `CORS_ORIGINS` lists every web address used on stage (`DEMO-CHECKLIST.md` §2 row 6) (from Dominik, 12-06)
- [ ] **Your `7f72534` broke 6 backend tests; fixed in Dominik's next push** (12-06): the plate tests now expect
      "HUABC123" (your no-spaces change is kept), and the warning "The shipment had truck X, the CMR names Y" was an
      empty `// Generate warning` block: restored. Please run `npm run typecheck && npm test` before each push (from Dominik, 12-06)
- [x] (nameRo no longer used) `shipmentExtract.ts` nameRo rule: "Translate a material by its exact meaning (laiton/Messing/brass = ALAMA…)".
      Lumière run read "laiton" as ALUMINIU. Re-run the accuracy check when you can (from Dominik, 12-06)
- [ ] On the shared laptop set `AI_TIMEOUT_MS=120000` in `backend/.env` (SHARED-BACKEND.md said 300000). The app now
      waits 180 s for document reading and must outlast the backend. Your driver photo check runs a full reading
      (21-74 s), so the driver upload uses the same 180 s (from Krisztian, 12-05)

- [ ] FYI, I changed your cases: ML-HU-401 and ML-PL-405 `goods.0.netKg` now accept the kg quantity
      (`[null, 625.5]`, `[null, 780.25]`): the line is sold in kg, so it is the net weight. Revert if you disagree.
      Code now also fixes a supplier read as the Romanian buyer (from Dominik, 12-05)

- [ ] Your Ministral run: 617/636 (97%), thanks. Code now fills empty weight (12 languages), supplier VAT
      and the e-mail's plates / carrier / date from the text (`72910dc`). Please re-run Ministral and Qwen
      (`npm run ai:accuracy -- --all`); the score is now model + code, as the app delivers it (from Dominik, 12-05)

- [ ] Qwen3.5 9B (thinking off, context 30000) scored 146/163 (90%) on all 9 samples (PROGRESS, Dominik
      19:30). Code fixes landed (`e285c17`): new output field `buyer`, VAT format check, terms pages not sent,
      weight found in the PDF text, test accepts the key or its code. Please re-run Ministral and Qwen
      on the same code and compare. Careful with prompt lines that name this one seller's layout
      ("Adresse Livraison", "workshop preparation", "Auto:"): they help the 5 real papers but say
      nothing about other suppliers; keep 2 papers aside to check (from Dominik, 12-05)

- [ ] Robi's real case is now a test set: `backend/eval/extract/real/` (4 invoices, the e-mail, 156
      checks; answers checked against the ANAF notifications). Run `npm run ai:accuracy -- --real`
      with Ministral and compare with Qwen3.5 9B (thinking off). Traps in it: supplier vs the
      Romanian buyer on top of the page, "A FR" in the NC column, a service line with no price
      (not goods), "BORS 2" → 38 (from Dominik, 12-05)

- [ ] Your accuracy report's code fixes landed (`ae1c76b`, PROGRESS "Extractor fixes"): PDF text now has
      ` | ` between columns, a copied legend entry is recovered when the legend agrees, new optional
      `goods[].unitPrice` (prompt asks for it; quantity × price is checked), no currency = no lei
      value, conversions are warnings, country from the VAT prefix. Please re-run
      `npm run ai:accuracy` 3× at temperature 0: **72 checks now** (69 + `unitPrice` ×2 +
      `@supplierCountry`), so compare per field, not the total. Then the prompt trials
      (NC key alone, plate prefix, Poids total) (from Dominik, 12-05)

- [x] (npm ci, launch config moved) **`mobile/` is now `frontend/`, split into `src/web/` (operator) and `src/app/` (driver)** (`9d4c9fc`, `c3ab456`, agreed by the team). After pulling: `cd frontend && npm ci`; start Expo from `frontend/`; point your agent's notes and launch configs at the new paths. File map: `frontend/README.md` (from Aron, 12-05)

- [ ] **Shared backend for the demo**: share the Wi-Fi IPv4 address for the joint run and APK. Keep
      internet available for BNR conversions and confirm `/health` from a phone on that network.
      The backend and LM Studio both run on Roby's laptop. See `docs/SHARED-BACKEND.md` (from Aron, 12-05).

- [ ] Run **`cd backend && npm run ai:accuracy`** with your LM Studio model (`AI_PROVIDER=openai-compatible`
      in `backend/.env`). It runs `shipment-extract` on the samples in `backend/eval/extract/` (demo invoice
      and CMR photos, a fictitious French PDF invoice with NC keys, a fictitious transport e-mail) and
      prints **right / empty / wrong** per field: this replaces logging by hand. Tune the prompt until
      nothing is "wrong" ("empty" is safe). New in the task (`0cec0b1`, WORKFLOW.md §7): input can be
      **text** (a PDF's text or the e-mail), so a non-vision model can read those; new output fields
      `goods[].nameRo`, `transport.trailerPlate`, `borderCrossing`; the task asks for at least 6000
      output tokens. Real-case pages: run them locally as extra cases, never commit them (from Dominik, 12-05)

- [ ] `shipment-extract` changed for real invoices (`5d88e80`, read `docs/etransport/WORKFLOW.md` §7): the
      output has two new fields, `totalValue` (invoice total excl. VAT) and `ncLegend` (footer
      key → code), and the prompt leaves out non-goods lines and copies NC keys as printed. Code does
      the legend lookup, grouping and checks. Please test it with your LM Studio model (vision
      needed: the input is a photo) on the real-case invoice pages, and log per field what came back
      right, empty or wrong. Keep the output schema; tune only the prompt text. Your PowerShell
      flow's XML-writing and file-saving steps are not needed: code builds and checks the ANAF XML
      (from Dominik, 12-05)

- [x] Register the extraction task `shipment-extract`: written by Dominik (agreed), `a7a1099`
      → `backend/src/modules/ai/tasks/shipmentExtract.ts` (from Dominik, 12-05)
- [ ] Run `shipment-extract` on the local model (Qwen via LM Studio, `AI_PROVIDER=openai-compatible`)
      with the demo invoice + CMR (`frontend/assets/demo`) and real documents; measure which fields
      come back right, tune the prompt in that file (keep the output schema), log the numbers in
      `PROGRESS.md`. `npm run ai:smoke` and `POST /ai/run {task:"shipment-extract", input:{kind, imageBase64}}`
      call it directly (from Dominik, 12-05)

## For Krisztian (ANAF simulator)

- [ ] Lean Canvas ready in `docs/LEAN_CANVAS.md` (optional slide 9b, pointer in PITCH.md). Check the *(proposal)* boxes (Channels, Costs, Key metrics) and add it to the slides if we use it (from Dávid, 12-06)

- [ ] Pitch slide 7 step 6 says "15 days left": with the demo papers the transport date is 7 Dec, so before that day the phone shows "Starts 7 Dec 2026 · valid until 21 Dec". Say "valid 15 days from the transport date" (`docs/REHEARSAL.md` §2) (from Dominik, 12-06)
- [ ] **`mobile/` is now `frontend/`, split into `src/web/` (operator) and `src/app/` (driver)** (`9d4c9fc`, `c3ab456`, agreed by the team). After pulling: `cd frontend && npm ci`; start Expo from `frontend/`; point your agent's notes and launch configs at the new paths. File map: `frontend/README.md` (from Aron, 12-05)

- [ ] For the demo and joint tests use **Roby's shared backend** (same Wi-Fi). Point your app at
      `http://<IP>:3000` using Roby's current Wi-Fi IPv4 address. See `docs/SHARED-BACKEND.md`.
      Keep your local backend for building and tests (from Dominik, 12-05)

- [x] Replace the "From git log" line in your `PROGRESS.md` section with your own report
      (from Dominik, 12-04) (done in this push)

## For Dávid (operator web)

- [x] (checked live 12-06: add with plate, Edit plate, "Truck X" in the list) FYI (from Dominik, 12-06): drivers have an optional usual truck (`Driver.plate`). Add driver (Settings and the
      one under Review's driver picker) and the Drivers card's Edit row have a plate field; the list shows "Truck X".
      `renameDriver` is now `updateDriver(id, name, plate)` in `web/services/shipments.ts`; Edit / Save no longer say "name"

- [x] (checked live 12-06; 6bedc1d drops the wordmark text and "Office" below 600 px so the menu no longer runs over them) FYI: office header (Dominik, 12-06): `web/components/OfficeHeader.tsx` (menu, company from `GET /company`,
      RO | EN, user initial) on every office screen via `officeHeader()` in `RootNavigator.tsx`; the bottom tab
      bar is hidden. A screen that wants its own `headerRight` now replaces all of this, so add to it instead

- [x] (checked live 12-06) FYI: back arrow in the office header (Dominik, 12-06): new `web/components/BackButton.tsx`, shown left of the
      wordmark when `navigation.canGoBack()`; `RootNavigator.tsx` office `headerLeft` is now a row of both

- [x] (checked live 12-06 on the new Drivers screen: code once after Add driver, New code) **Driver login codes in your screens** (Dominik, 12-06, `4c9c4c7`): `POST /drivers` answers `{id, name, code}`;
      the code shows once in the new `web/components/DriverCodeBox.tsx` after Add driver (Settings and Review). Settings
      has **New code** per driver (`POST /drivers/:driverId/code`; the old phone is logged out) and a note on drivers
      with no code (`Driver.hasCode`). Strings `codeFor`, `codeHint`, `codeDone`, `newCode`, `newCodeHint`,
      `couldNotRenew`, `noCode` (EN + RO). `GET /drivers` is office-only now

- [x] (checked live 12-06: plates in Running, UIT pass + Closed stamp, Valid stamp on Declaration) **CargoPass look, both apps** (Dominik, 12-06): new shared `components/Plate.tsx` (EU number plate),
      `RouteLine.tsx` (border barrier → dashed lane → town pin), `Stamp.tsx` (rubber stamp); tokens `plateColors`,
      `roadColors`; office headings/buttons now in Overpass (the driver app's road-sign font), body stays Inter.
      Pull before touching these screens. Yours: CargoPass wordmark in `HomeButton`, Valid stamp on Declaration, UIT as a yellow pass with QR stub + Closed stamp on Shipment detail, plates in the Running list

- [x] (checked live 12-06: opening Capture stores nothing) **New shipment is created at the first save now** (Dominik, 12-06, on top of your `757f4fb`): "New shipment"
      only opens Capture (`Capture: { shipmentId?, fresh? }`); the draft is created when a paper is chosen or the
      e-mail is saved (`ensureShipment` in CaptureScreen, `TransportEmailBox` takes `shipment: null` + `ensureShipment`).
      Your ask-before-discard and Save draft stay; Save draft is off until something is added. Pull before touching Capture (from Dominik, 12-06)
- [x] (seen 12-06) **New office look + simpler Capture** (Dominik, 12-05): white, Inter, small corners; one "Add photo or PDF"
      button, folded "Sent by", delivery note behind a link. Run `npm install` after pulling. See
      `docs/FRONTEND-CHANGES.md` §10 (from Dominik, 12-05)
- [x] (seen 12-06) **The login page is gone** (Dominik, 12-05): the app opens straight on the tabs, Settings has no
      "Log out". Pull before you touch `SettingsScreen.tsx` or `RootNavigator.tsx`. See `docs/FRONTEND-CHANGES.md` §9 (from Dominik, 12-05)
- [x] (seen 12-06) **Review is more compact** (Aron, 12-05 ~23:45): hints and OK notes only on focus/problem, source on the
      label line, folded goods notes, no Operation card, border crossing summary + "Change", e-mail as a button.
      Pull before you touch `ReviewScreen.tsx`, `FieldRow.tsx` or `TransportEmailBox.tsx` (from Aron, 12-05)

- [x] (done by Krisztian in your file: `readDocuments` now waits 180 s, `MODEL_READ_TIMEOUT_MS` in
      `services/apiClient.ts`) "Read documents" gives up after 60 s (`readDocuments`, `web/services/shipments.ts:108`), but in Dominik's
      Qwen 3.5 9B run one document took 21-74 s (`benchmark/photos/`), so invoice + CMR + e-mail is about 60 s
      and a 2-page invoice alone is 74 s. Raise the limit to match the backend's `AI_TIMEOUT_MS`, or time it on
      the demo laptop first (from Krisztian, 12-05)

- [x] (done: Add driver, 15fc5a2 and the Drivers screen) "Add driver" form: the app has no demo drivers any more; `POST /drivers { name }` (FRONTEND-CHANGES §8).
      I also removed Capture's "Use demo document" buttons and Settings' "Reset demo data" in your area,
      as the team asked for no mock data; please check the screens (from Dominik, 12-05)

- [x] (seen 12-06) **Review layout changed while you were out** (Aron approved, done by Aron's agent 12-05 ~18:10): bands
      across the page instead of viewer-left / cards-right; goods lines 3 across; the paper opens in a right
      side panel from "Show paper" (header) or any source link. Design: `docs/superpowers/specs/2026-12-05-review-bands-design.md`.
      Also new today in your area: Remove page (Capture + Review), Convert from EUR, fonts, all in `PROGRESS.md`
      (your section). Pull before you touch `ReviewScreen.tsx` (from Aron, 12-05)

- [x] (npm ci done) The app font is now **Overpass**, with **Overpass Mono** for codes (`2370488`, `8f6017a`, agreed with Aron): after pulling, `cd frontend && npm ci` (Barlow packages removed). Your screens keep their `fontFamily` tokens (the old names map to Overpass); your UIT and plate styles (Inbox, ShipmentDetail) now use `fontFamily.mono`. Checked at laptop width; `presentation.html` still uses system fonts (your GAPS line) (from Aron, 12-05)

- [x] (seen) While your Claude was out, Aron did your list with your OK: PDF flow and No UIT badge checked live (nothing broke), polish done (`2b51506`, `dd0e1ea`); see your PROGRESS section. Left for you: the BNR lookup design; `GET /exchange-rates/EUR?date=` already exists (from Aron, 12-05)

- [x] (done) **`mobile/` is now `frontend/`, split into `src/web/` (operator) and `src/app/` (driver)** (`9d4c9fc`, `c3ab456`, agreed by the team). After pulling: `cd frontend && npm ci`; start Expo from `frontend/`; point your agent's notes and launch configs at the new paths. File map: `frontend/README.md` (from Aron, 12-05)

- [ ] For the demo and joint tests use **Roby's shared backend** (same Wi-Fi). Point your app at
      `http://<IP>:3000` using Roby's current Wi-Fi IPv4 address. See `docs/SHARED-BACKEND.md`.
      Keep your local backend for building and tests (from Dominik, 12-05)

- [x] (a4571c8) `StatusBadge` has `noUit` ("No UIT needed", check icon, success tone) since `43b9c2d`: use it on no-UIT loads instead of hiding the badge (from Aron, 12-05)

- [x] (1169cd5, 3176a37, ec285cc, f84ff61, 967a50c) Read `docs/FRONTEND-CHANGES.md` §3 "Extractor" (`0cec0b1`): PDF upload (`pdfBase64`) and viewer,
      the transport e-mail box (`POST /shipments/:id/request`), the trailer plate field, `from: "request"`,
      the new border warnings, 409 `NO_TEXT`. Your checklist is there (from Dominik, 12-05)

- [x] (e2bb664, 776c18b, 0539666) Read `docs/FRONTEND-CHANGES.md` §2 "Where each paper and field came from" (`9c381c1`): document
      `source` / `addedBy` / `addedAt`, upload `source` picker, `fieldSources` on Review (from Dominik, 12-05)

- [x] (04b72b4) Read `docs/FRONTEND-CHANGES.md` §1 "No UIT needed" (`b7b954e`): new `DriverTrip.declarationNeeded`,
      submit 409 `NOT_NEEDED`, Delivered / confirm without a UIT. Your checklist is there; tick it in
      that file (from Dominik, 12-05)

- [x] (0539666: Goods notes card on Review) FYI (`5d88e80`): after Read documents, goods are ANAF **rows** (lines with the same NC code grouped),
      and Review gets new `goods` checks: ok notes ("NC codes of 3 lines taken from the invoice's
      legend", "12 invoice lines grouped into 1 row by NC code", "10-digit NC codes cut to 8") and
      warnings ("net weight set equal to gross", "invoice total says ...", "Invoice X not used: one
      invoice per shipment for now"). Nothing to change if the checks list already shows ok notes
      (from Dominik, 12-05)

- [x] (done) Run `npm install` in `frontend`: new package `expo-notifications` (`6e78b19`) for the driver's UIT expiry reminders; the web build is unaffected (from Aron, 12-05)

- [x] **Your driver-papers ask to Dominik is DONE** (operator side built: `e0c9607`, `197a34a`) (`cd82ad7`, ticked in Dominik's section):
      `POST /drivers/:driverId/shipments { plate }` + invoice / CMR / aviz photos on that draft +
      the plate rule in Read documents. You can build the Inbox card and the "From the driver" labels
      now. Two choices Dominik made: (1) a driver's own papers are visible on every driver route, so
      Delivered / Truck changed on them answer 409 (no UIT yet), not 404; (2) at most 5 papers wait
      per driver (409 `TOO_MANY_PAPERS`). Road photos (sent after review) carry `fromRoad: true` and
      stay out of the XML; papers photos are declared like yours (from Dominik, 12-05)
- [x] Fields for the card (used: draft + `byDriver` photo; `e0c9607`): the draft has `driverId`, `transport.plate` and
      `fromDriver: true`; its photos have `byDriver: true` (`fromRoad: false`), so your Inbox rule
      (draft + driverId + a `byDriver` document) works; `fromDriver` also catches papers whose photos
      have not arrived yet. Read documents keeps the CMR's plate and adds a `transport.plate` warning
      "The driver sent truck X, the CMR names Y" when they differ (from Dominik, 12-05)

- [x] Run `npm run seed -- --reset-shipments` once in `backend` to get the fixed s-demo weights
      (from Dominik, 12-05)
- [x] Run `npm run seed -- --reset-shipments` once more to get the s-demo photos (from Dominik, 12-05)
- [x] `readDocuments` in `web/services/shipments.ts` can use `POST /shipments/:id/extract` (no body; needs a stored photo): it
      returns the filled `Shipment` in `needs_review` (from Dominik, 12-05) `c669263`
- [x] `confirmDelivery` can use `POST /shipments/:id/confirm` `{ kind, note? }` (note = what was
      missing/refused, max 200 chars, goes to ANAF); it returns the closed `Shipment` (from Dominik, 12-05) `c669263`

- [x] (`2aac23f`, `49f755c`) Inbox "Truck changed" card: Approve = `POST /shipments/:id/vehicle` (no body, or `{ plate, note }`),
      sends ANAF's `modifVehicul`; Refuse = `DELETE /shipments/:id/truck-change`. Both return the `Shipment` (from Dominik, 12-05)
- [x] (ShipmentDetail part: `080c7ee`; hand-typed EUR value helper not built, see GAPS) Review: values from EUR invoices now arrive in lei (note on `goods`); for a value typed by hand,
      `GET /exchange-rates/EUR?date=YYYY-MM-DD` → `{ rate, date }`. Driver photos are documents with
      `byDriver: true` (show them on ShipmentDetail) (from Dominik, 12-05)

## For Aron (driver Android)

- [ ] FYI (from Dávid, 12-06): **the driver's plate stays in sync on the phone.** `DriverContext` has `refreshMe()` (asks
      `/drivers/me`, saves a new name or plate); My trips calls it on every poll, so an office edit shows within seconds.
      My trips shows the driver's plate (`Plate`, sm) left of the language switch; new string `trips.yourTruck` (EN + RO).
      An accepted TRUCK CHANGED now also becomes the driver's usual plate. Pull before touching `MyTripsScreen.tsx`.
- [ ] FYI (from Dominik, 12-06): **driver notifications and Romanian.** The phone now notifies when the office changes a
      trip (UIT arrived, no UIT needed, truck change approved / refused, closed; `app/services/tripUpdates.ts`, own Android
      channel "Trip updates"); a tap on any notification, expiry reminders included, opens that trip (`notificationTaps.ts`,
      a ref on the driver `NavigationContainer`). Server errors are said by the app per error code (`app/i18n/driverErrors.ts`),
      the no-UIT reason from `declarationNeeded.grossKg`. Please try them on the phone in your next APK

- [ ] FYI (from Dominik, 12-06): Send papers now uses the office's Capture layout (a card per paper: preview, name,
      page count; Aviz behind "Add an aviz (optional)"), and fills the plate with the office's plate for the driver
      (`Driver.plate`, from login / `/drivers/me`), else the last trip's. Please check it on the phone in your next APK

- [ ] **Build the demo APK** (Dominik, 12-06). Put the shared backend's address in `frontend/eas.json` →
      `preview.env.EXPO_PUBLIC_API_URL` (set to Dominik's laptop `http://192.168.1.148:3000`, 12-06), then from `frontend/`:
      `npm install`, `npx eas-cli login`, `npx eas-cli build -p android --profile preview` (cloud, ~10-20 min, gives a
      link/QR to the `.apk`). Without an Expo account, with Android Studio: `EXPO_PUBLIC_API_URL=http://<IP>:3000
      npx expo run:android --variant release`. Plain http now works in the APK (`usesCleartextTraffic`)

- [ ] **Send papers = the office's Capture** (Dominik, 12-06): invoice, CMR, aviz in that order, several pages each,
      each page a photo or a PDF (`app/services/pickPdf.ts`, `expo-document-picker` + `expo-file-system`: run
      `npm install`, then rebuild the APK). Strings `papers.page`, `pageOf`, `addPage`, `pdf`, `unreadablePdf`;
      `sendN` now counts pages. `sendTripPhoto` → `sendTripPage(driverId, tripId, kind, {imageBase64} | {pdfBase64})`

- [ ] **Drivers log in with a code now** (Dominik, 12-06, `38601fd`): "Who's driving?" is gone. The first screen is
      `DriverLoginScreen` (one code field, `K7QM-4TXP`, from the office's Settings); `DriverContext` has `logIn(code)` /
      `logOut()` (was `pick` / `forget`), "Not you?" is "Log out". Every call in `app/services/driver.ts` sends the
      driver's token (`driverRequest`); a 401 drops back to the login. Strings `login.*`, `trips.logOut*` (EN + RO).
      Pull before touching these files; rebuild the APK. A phone with a driver picked before this opens on Log in

- [ ] **CargoPass look, both apps** (Dominik, 12-06): new shared `components/Plate.tsx` (EU number plate),
      `RouteLine.tsx` (border barrier → dashed lane → town pin), `Stamp.tsx` (rubber stamp); tokens `plateColors`,
      `roadColors`; office headings/buttons now in Overpass (the driver app's road-sign font), body stays Inter.
      Pull before touching these screens. Yours: plates and route lines in My trips and Trip, ticket notches + tear line on the UIT block, Closed stamp (string `trip.closedStamp`, RO "Închis"). Rebuild the APK

- [ ] The app is now **CargoPass** (`frontend/src/config/project.ts`): rebuild the APK against the shared backend for the demo phone (from Dominik, 12-06)
- [ ] FYI: the office can now rename and delete drivers (Settings, `15fc5a2`). A deleted driver's saved choice on a phone gets 404 on trips: your "forget a driver the server no longer knows" (571ec61) covers it (from Dávid, 12-06)

- [x] (d65531d, done by Dávid with his OK; FYI it is in your SendPapersScreen + word list) Send papers: when a photo upload answers 422 `PHOTO_UNREADABLE`, stop on that slot, say in RO/EN "This photo is blurry or shows nothing. Take it again.", clear that photo, keep the ones already sent; other errors as now. Backend: Dominik + Roby (from Dávid, 12-05)

- [ ] No demo drivers any more: the picker list is empty until the office adds drivers; a short
      "no drivers yet" text please (FRONTEND-CHANGES §8) (from Dominik, 12-05)

- [ ] FYI: I gave the RO and EN pills in `LanguageSwitch` the same fixed width (`2feb39c`, `i18n/LanguageContext.tsx`, one style line); RO was 34 px and EN 33 px wide (from Dávid, 12-05)

- [ ] For the demo and joint tests use **Roby's shared backend** (same Wi-Fi). Point your app at
      `http://<IP>:3000` using Roby's current Wi-Fi IPv4 address. See `docs/SHARED-BACKEND.md`.
      Keep your local backend for building and tests (from Dominik, 12-05)

- [x] FYI: the mobile test script from `199067a` used single quotes; on Windows they matched no files, so `npm test` ran 0 tests and still passed. Now `node --test \"src/**/*.test.ts\"` (`26168d7`), 48 tests run on Windows and Unix; please keep the double quotes (from Dávid, 12-05): read; keeping the double quotes

- [x] `StatusBadge`: a "No UIT needed" variant (e.g. status `noUit`) for a `ready` load with `declarationNeeded.required === false`; today it can only say "Ready to send", which is false for these loads, so the operator screens hide the badge (from Dávid, 12-05): done in `43b9c2d` (`noUit`: "No UIT needed", check icon, success tone); you can show it instead of hiding the badge

- [x] Read `docs/FRONTEND-CHANGES.md` §1 "No UIT needed" (`b7b954e`): new `DriverTrip.declarationNeeded`,
      submit 409 `NOT_NEEDED`, Delivered / confirm without a UIT. Your checklist is there; tick it in
      that file (from Dominik, 12-05): done, ticked there (`43b9c2d`, `3642933`)

- [x] FYI, Dominik changed your files (`2c81e00`): the driver app works offline. `app/services/savedTrips.ts`
      (new, tested) keeps the last trip list per driver; `loadMyTrips()` in `app/services/driver.ts` returns
      it with `offlineSince` when the server can't be reached; MyTrips and TripDetail show a "No
      internet" banner and the saved UIT + QR; "Not you?" forgets the saved trips. Checked in the
      browser with the backend stopped. Pull before you edit those screens (from Dominik, 12-05)

- [x] Backend ready (`cd82ad7`): `POST /drivers/:driverId/shipments { plate }` → 201 `DriverTrip`
      (`status: "draft"`); then `POST .../trips/:tripId/documents { kind: "invoice"|"cmr"|"aviz", imageBase64 }`
      per photo. The trip stays on `GET /drivers/:driverId/trips` as `draft` → `needs_review` → `ready`
      → `declared` (UIT). 409 `TOO_MANY_PAPERS` after 5 waiting. Invoice photos only on papers, not on
      the road (from Dominik, 12-05): `9b2a608`
- [x] Driver papers (same design doc): "Send papers" on My trips: plate (prefilled from the last trip), photos tagged CMR / Factură / Aviz, then the draft shows "Papers sent, waiting for the office" until the UIT arrives. Needs Dominik's new route (from Dávid, 12-05): `9b2a608`

- [x] `DriverTrip` has two new fields: `documentCount` (photos the driver sent) and
      `truckChange: { plate } | null`; add them to `DriverTrip` in `frontend/src/types.ts` (from Dominik, 12-05): `7febc1a`
- [x] Photo upload is live: `POST /drivers/${driverId}/trips/${tripId}/documents` `{ kind: "cmr"|"aviz", imageBase64 }`
      as you specified; returns the `DriverTrip` (from Dominik, 12-05): `e58fedf`
- [x] TRUCK CHANGED: `POST /drivers/${driverId}/trips/${tripId}/truck-change` `{ plate }` on a declared trip;
      the trip shows `truckChange` until the office sends it to ANAF, then `plate` is the new one (from Dominik, 12-05): `e58fedf`

- [x] Driver screens: import `usePoll` from `services/usePoll` instead of `useMockSync` (renamed; `useMockSync.ts` is now a small alias so the build stays green). Pass `load` itself (it returns a promise) so a slow reload is never stacked (from Dávid, 12-05): `8c09cb1`

- [x] Drop the driver login: the driver picks their name from `GET /drivers` (`[{ id, name }]`,
      no login) and the app keeps the id; replace the `role === "driver"` check in
      `RootNavigator` (from Dominik, 12-04): `63fdbe9`
- [x] In `app/services/driver.ts` set `USE_MOCK=false` and use `GET /drivers/${driverId}/trips` and
      `POST /drivers/${driverId}/trips/${tripId}/delivered` (from Dominik, 12-04): `9d4ee89`
- [x] Replace the "From git log" line in your `PROGRESS.md` section with your own report
      (from Dominik, 12-04)
