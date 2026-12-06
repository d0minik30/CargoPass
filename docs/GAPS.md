# Gaps: missing, skipped, shortcuts

Everything we know is **not done, done halfway, or done the quick way**. One section per
person (what lies in their area) plus **Nobody yet**. Rules: `AGENTS.md` → "Gaps".

- `missing`: in scope (`PROJECT.md` §2.1), not built yet
- `shortcut`: built the quick way; there is a `// shortcut:` comment at the place in the code
- `later`: deliberately out of the hackathon (WON'T / real product), keep for the pitch

Format: `- [ ] <kind> · what · where (who added, date)`. Tick `[x]` with the commit when fixed;
delete ticked lines after a day.

## Dominik (backend)

- [ ] shortcut · a CUI ANAF's register does not know is accepted without a note (our test papers use made-up
      CUIs); for real use make it an error again. ANAF not answering adds no note either · `runChecks.ts` (Dominik, 12-06)
- [ ] shortcut · the automatic reading of driver papers runs in memory: a server restart mid-reading leaves `autoRead: "reading"` (the operator can still tap Read documents); an operator Read documents during it runs a second reading · `modules/shipments/autoRead.ts` (Dominik, 12-06)

- [ ] shortcut · the 2nd and later invoices of a PDF get a document of their own that shares the PDF's
      file (its preview shows the whole PDF) · `extract.ts` (Dominik, 12-06)
- [ ] shortcut · a rare unit code on a whole quantity (FL, FC: real UN/ECE codes, but on the real invoice
      the end of the product name "CELESTE/FL") is counted as pieces, with a "check it" note · `invoiceGoods.ts` (Dominik, 12-06)

- [ ] missing · the CMR-number-is-the-delivery-note check needs text: a CMR photo read without OCR (not Windows, or no `PHOTO_OCR_SCRIPT`) and no PDF on the shipment is not checked · `modules/shipments/extract.ts` (Dominik, 12-06)
- [ ] shortcut · goods names come from a hand-picked table of ~150 NC headings; a code not in it keeps the invoice's text and a warning asks for the Romanian name · `modules/shipments/ncNames.ts` (Dominik, 12-06)
- [x] (fixed: names from the NC code, `ncNames.ts`) later · a German invoice re-read from its PDF table loses the model's Romanian goods names (`nameRo`): the declaration gets the German description. Kept on purpose until the model's names are good (see Roby's handoff) · `modules/shipments/textFallbacks.ts` (Dominik, 12-06)
- [ ] shortcut · OCR table rows fill an invoice photo's goods lines only when OCR found as many rows as the model, matched in order · `modules/shipments/photoOcr.ts` (Dominik, 12-06)
- [ ] later · the driver's photo upload check (422 `PHOTO_UNREADABLE`) reads without OCR, to stay fast; the full reading at Extract uses it · `modules/drivers/drivers.service.ts` (Dominik, 12-06)
- [ ] shortcut · the same page added twice is read once only when it is an exact copy (same kind, same bytes); two photos of the same page are both read and their goods doubled · `modules/shipments/extract.ts` (Dominik, 12-06)
- [ ] shortcut · an invoice line with no unit gets one without a note: kg (KGM) when the quantity is a fraction or equals its weight, else pieces (H87); a line counted in m or litres would be wrong · `modules/shipments/invoiceGoods.ts` (Dominik, 12-06)
- [x] A document gross total no longer fills several goods rows. Missing net and gross weights are left for operator review. See `modules/shipments/invoiceGoods.ts` (Roby, 12-06).
- [ ] shortcut · removing a declared shipment does not cancel its UIT at ANAF (the confirm tells the operator to do it there) · `shipments.service.ts` (Dominik, 12-06)
- [ ] shortcut · a gross total over several goods rows is shared out by net weight (team rule): an estimate, flagged as a warning; packaging may really differ per row · `invoiceGoods.ts` (Dominik, 12-06)
- [ ] shortcut · no login page (`OFFICE_LOGIN=off`, the default): anyone who can reach the backend acts as the office (admin). Fine on our own Wi-Fi/hotspot for the demo; set `OFFICE_LOGIN=on` (and bring a login back) before any public use · `middleware/authGuard.ts` (Dominik, 12-05)
- [ ] later · a trip delivered before `0fd4c79` with a pending truck change keeps a TRUCK card that cannot be approved (`/vehicle` needs `declared`); we do not send `modifVehicul` after delivery because ANAF accepting it is unknown. Refusing it (`DELETE …/truck-change`) works · `modules/shipments/vehicle.ts` (Dominik, 12-05)
- [ ] later · `POST /shipments/:id/vehicle` with an explicit `plate` clears `truckChange` even when the driver reported a newer plate meanwhile; that newer report is lost (the driver must report again) · `modules/shipments/vehicle.ts` (Dávid, 12-05)
- [ ] shortcut · a terms page is found by its heading and having no amount; a terms page with a
      price example is still sent · `modules/shipments/pdfText.ts` (Dominik, 12-05)
- [x] (a831797, Dávid) missing · the operator web has no screen to add a driver: use `npm run seed -- --driver "Name"` or
      `POST /drivers`; no rename / delete of a driver · `modules/drivers` (Dominik, 12-05)
- [ ] shortcut · code fills empty fields from the text only when said once and plainly (labels in a fixed list of
      languages; one foreign VAT number; one RO VAT number and one labelled date in the e-mail); a photo has
      no text, so nothing is filled there · `modules/shipments/textFallbacks.ts` (Dominik, 12-05)
- [ ] shortcut · a supplier read as the Romanian buyer is fixed only when the text names the company with the read
      name's first two words and a foreign legal form (SAS, GmbH, SL…); otherwise the "supplier = buyer" warning
      stays · `modules/shipments/textFallbacks.ts` (Dominik, 12-05)
- [ ] shortcut · VAT numbers are checked by format only (no VIES lookup, no check digit) ·
      `modules/shipments/extraction.ts` (Dominik, 12-05)
- [ ] later · remove `backend/eval/extract/real/` (Robi's real papers, public repo) before the demo; the
      git history keeps them anyway · WORKFLOW.md §0 (Dominik, 12-05)
- [x] (several invoices per PDF: `splitInvoices`) missing · a supplier PDF often holds several invoices (the real case: 2 per PDF); one PDF = one
      reading, so only one invoice number is read: split the PDF or add phase 2 · `extract.ts` (Dominik, 12-05)
- [ ] shortcut · quantity × unit price check: a discount column is not read, so a discounted line
      is flagged too · `modules/shipments/invoiceGoods.ts` (Dominik, 12-05)
- [ ] shortcut · PDF columns are found by gap width (1.2 font sizes): a very tight table can lose a
      ` | `, a letter-spaced title can gain one · `modules/shipments/pdfText.ts` (Dominik, 12-05)
- [x] missing · `POST /shipments/:id/extract`: `b38ec25`
- [x] shortcut · `/extract` returned demo values until the AI task existed: task added `a7a1099`
- [x] shortcut · `AI_PROVIDER=mock` removed from the app, test-only now (`dc95833`); was: answered the demo Fliesen Weber values for any photo (offline
      demo); a real model needs `openai-compatible` or `anthropic` · `ai/tasks/shipmentExtract.ts` (Dominik, 12-05)
- [ ] shortcut · `/extract` reads the photos one after another in one request (slow model = long
      wait); a value not in lei stays empty with a warning · `extract.ts`, `extraction.ts` (Dominik, 12-05)
- [x] missing · `POST /shipments/:id/confirm` full / partial / rejected → `closed` (SHOULD): `e43157a`
- [x] missing · `POST /shipments/:id/vehicle` truck change (SHOULD): `0a539fd`
- [x] missing · "Is a declaration needed?" rule: `4c2a6bd`
- [x] missing · validators: CUI check digit, live ANAF lookup, sums, border side: `8dd678e`, `f6b0622`, `ccd89f2`, `6afb6a8`
- [x] shortcut · ANAF register answer never called live: checked live from a laptop 12-05 (found, active)
- [ ] shortcut · ANAF's test CUIs (90000669, 90000650) are not looked up: the demo carrier uses one
      · `modules/shipments/runChecks.ts` (Dominik, 12-05)
- [ ] shortcut · the live lookup awaits between load and save of an edit: a second edit in that
      moment is overwritten (cached a day, so only the first lookup waits) · `shipments.service.ts` (Dominik, 12-05)
- [ ] shortcut · vehicle assumed ≥ 2.5 t; high-risk goods only named (they matter for domestic
      transport, not built) · `modules/shipments/declarationRule.ts` (Dominik, 12-05)
- [ ] shortcut · border side by supplier country only (BG/EL/CY via Bulgaria, others via Hungary),
      a warning not an error · `shipments.checks.ts` (Dominik, 12-05)
- [x] missing · CMR vs invoice cross-check: weight and plate (`0380725`); dates are not compared on purpose
      (an invoice is often dated before or after the transport)
- [ ] shortcut · sums checked for gross weight only (lines vs the document's total); no value total
      is read · `extraction.ts` (Dominik, 12-05)
- [x] missing · BNR exchange rate: `0f84694`
- [x] shortcut · BNR never fetched live: checked 12-05; www.bnr.ro now answers the old XML path
      with its home page, so rates come from `curs.bnr.ro` (fixed in this push)
- [ ] shortcut · the rate of the invoice date (weekend → the day before); VAT rules can ask for
      another day in some cases · `modules/shipments/extract.ts` (Dominik, 12-05)
- [x] (`61f3b9c`: driver token) shortcut · truck change and road photos are public driver routes like Delivered: anyone with a
      driver and trip id can send them (photos rate-limited) · `modules/drivers` (Dominik, 12-05)
- [x] shortcut · a busy vehicle change re-sent on retry: sent once now `9fed65f`
- [x] missing · demo photos of s-demo not seeded: `2fcc2b0`
- [x] shortcut · no demo seeding any more (`dc95833`); was: demo photos are read from `frontend/assets/demo` at seed time; a backend-only deploy
      seeds s-demo without photos · `db/demoShipments.ts` (Dominik, 12-05)
- [x] shortcut · a busy confirmation re-sent on retry: sent once now `9fed65f`
- [ ] shortcut · company profile is constants: declarant CUI `90000650` (ANAF test CUI), name
      "DEMO INDUSTRIE SRL" (the buyer on the demo papers; was BuildCo SRL) · `modules/shipments/declaration.ts` (Dominik, 12-05)
- [ ] shortcut · delivery county known only for the 42 county seats · `declaration.ts` (Dominik, 12-05)
- [x] (`61f3b9c`: code login, `/drivers/:driverId/*` need that driver's token) shortcut · drivers have no login: anyone who knows `d-1` sees that driver's trips and can
      mark them delivered · `modules/drivers` (Dominik, 12-05)
- [ ] shortcut · a driver's session never expires; it ends on Log out or when the office gives a new code. With
      `OFFICE_LOGIN=off` anyone reaching the backend can also make a new code (the office routes are open) ·
      `middleware/driverGuard.ts` (Dominik, 12-06)
- [ ] shortcut · all operators share all shipments (one company per installation), no owner check
      · `shipments.service.ts` (Dominik, 12-05)
- [ ] shortcut · XML fixed choices: purpose code 101, no trailer plates (`nrRemorca`), street not
      split into `numar` / `codPostal` · `declaration.ts` (Dominik, 12-05)
- [ ] shortcut · `submit` waits up to 15 s on one request; if ANAF is still busy the app must call
      submit again · `modules/shipments/submit.ts` (Dominik, 12-05)
- [x] (`61f3b9c`: driver token) shortcut · "Send papers" is a public route like the other driver routes: anyone with a driver id
      can start drafts (rate limit + at most 5 waiting per driver) · `modules/drivers/drivers.service.ts` (Dominik, 12-05)
- [x] (several invoices per shipment; one shipment = one delivery address, chosen by the office) later · extract phase 2 (`WORKFLOW.md` §7): several invoices per shipment, one notification per
      delivery address, weight split over several rows. PDF input, the request e-mail, trailer plate
      and free-text border: done `0cec0b1` (Dominik, 12-05)
- [x] shortcut · an ANAF row's goods name was the first invoice line's text: generic Romanian name from the
      model, `0cec0b1` · `modules/shipments/invoiceGoods.ts`
- [ ] later · a scanned PDF (no text layer) is not read: warning "upload a photo"; no OCR, no
      PDF-page-to-image · `modules/shipments/pdfText.ts` (Dominik, 12-05)
- [ ] later · only the first trailer (`nrRemorca1`); `DriverTrip` does not show the trailer plate (Dominik, 12-05)
- [x] (no app mock now, `dc95833`; test reading in `tests/mockAi.ts`) shortcut · the demo invoice / CMR images print `RE-2026-04417` / `CMR-26-90812`, but the mock reading,
      `docs/etransport/demo-shipment/expected.json` and the ANAF docs say `RE-2026-04817` / `0047731`;
      `npm run ai:accuracy` scores the images as printed · `shipments/extraction.ts` demoReading (Dominik, 12-05)
- [ ] shortcut · a load below both thresholds cannot be declared voluntarily (submit answers
      `NOT_NEEDED`) · `modules/shipments/submit.ts` (Dominik, 12-05)
- [ ] later · papers forwarded by e-mail straight into the app (an inbox per company) would set
      `source` without the operator picking it (Dominik, 12-05)
- [ ] later · real ANAF API (qualified certificate + OAuth); `ANAF_MODE=real` throws today (Dominik, 12-05)
- [x] shortcut · "today" is the UTC date: fixed `bfd3bda` (Romanian date everywhere). Was: (`toISOString().slice(0, 10)` in `db/demoShipments.ts`): between
      00:00 and 02:00 Romanian time a new UIT starts yesterday and shows 14 days left, not 15 (Aron, 12-05)

## Roby (AI)

- [x] missing · extraction task: written by Dominik, `a7a1099` (`ai/tasks/shipmentExtract.ts`); tuning it is Roby's
- [ ] missing · model test on Romanian + German documents, measured accuracy (MUST: "measure, never invent"):
      the tool exists (`npm run ai:accuracy`, `0cec0b1`); the run on the local model and the numbers in
      `PROGRESS.md` are missing (Dominik, 12-05)
- [ ] missing · Claude fallback when the small model leaves required fields empty (SHOULD) (Dominik, 12-05)

## Krisztian (ANAF simulator)

From his handover (12-04):
- [ ] shortcut · BR-216 and BR-217 have no id in `business-rules.json`
- [ ] shortcut · the CIF in the upload URL is not compared with `codDeclarant` in the XML
- [ ] shortcut · a crash inside the Schematron engine answers 500, not a clean error
- [ ] shortcut · `confirmare`, `modifVehicul`, `stergere` do not look up the referenced UIT
- [ ] shortcut · guessed: 2 s "in prelucrare", index from 5000000001, 60/min, 5 MB, `dateResponse` format

From the read timeout (12-05):
- [ ] later · a document whose model answer fails validation is read twice (2 × `AI_TIMEOUT_MS`), so 3 slow documents can still pass the app's 180 s
- [ ] missing · no test for the `TIMEOUT` error: `apiClient.ts` imports Expo modules, which `node --test` cannot load

From the test cases (12-05):
- [ ] shortcut · test-case rates are placeholders (EUR 5.085, PLN 1.19), not real BNR rates · `docs/etransport/test-cases/*/expected.json`

## Dávid (operator web)

- [x] (6bedc1d: Delete draft now sits beside the row's open button, no React error, checked in the browser) later · Inbox Drafts: the Delete draft button sits inside the row's own button (a `<button>` in a `<button>`); React logs an error on every Inbox load and screen readers may announce it wrongly. Put Delete draft beside the row, not inside it · `web/screens/InboxScreen.tsx` Section (Aron, 12-06)
- [ ] shortcut · a new shipment left by closing the browser tab (not the app's back) stays as an empty draft; Delete draft in Running removes it; a failed quiet delete does the same · `web/screens/CaptureScreen.tsx` (Dávid, 12-06)
- [ ] shortcut · "Add photo or PDF" shrinks photos in the browser (longest side 2000 px, JPEG 0.7); an iPhone HEIC photo cannot be opened there and shows an error · `web/services/pickFile.ts` (Dominik, 12-05)
From the `// shortcut:` comments in `frontend/src` (12-05):
- [ ] shortcut · PDF upload and "Open PDF" are web only (the operator app runs in the browser); on Android the office adds photos and sees "Open the PDF in the web app" · `web/services/pickFile.ts`, `DocumentViewer.tsx` (Dávid, 12-05)
- [x] shortcut · PDF blob URLs are never revoked; each PDF shown stays in memory until the tab closes · `web/services/shipments.ts` (Dávid, 12-05) (`2b51506`)
- [x] (`7a87fca`..`91d425f`) missing · no way to remove a wrong page from a paper ("Add page" only appends; no backend delete route) · `CaptureScreen.tsx` (Dávid, 12-05)
- [x] (`6ec9d5f`) later · Capture: a remove and an add on the same shipment can run at the same time (add buttons and Read stay enabled while a remove is in flight); two answers out of order could show an old page list until reload · `CaptureScreen.tsx` (Aron, 12-05)
- [x] (71a63fd) shortcut · on a narrow screen a Review source link switches the viewer but does not scroll to it · `ReviewScreen.tsx` (Dávid, 12-05)
- [x] (71a63fd) later · a goods warning shows twice on Review ("Needs your attention" and "Goods notes") · `ReviewScreen.tsx` (Dávid, 12-05)
- [x] (1e0a6d4) later · Truck change box: the icon is not in the warning colour, and an old error or note stays when the driver reports again · `ShipmentDetailScreen.tsx` (Dávid, 12-05)
- [x] (f843934) later · a driver's papers draft shows in the Inbox only once its first photo arrives (`fromDriver` without photos is not a card) · `web/logic/inbox.ts` (Dávid, 12-05)
- [x] (`9a5dceb`) missing · Review has no BNR rate lookup for a value typed by hand in EUR (`GET /exchange-rates/EUR?date=`) (Dávid, 12-05)
- [ ] shortcut · Review's paper panel unmounts on close: it fetches the paper again and starts on the first page each time it opens (a source link still opens the right page) · `ReviewScreen.tsx` (Aron, 12-05)
- [ ] shortcut · EUR conversion on Review uses one rate day for all goods lines (the first dated invoice); a line from a second invoice of another day converts at the wrong day · `ReviewScreen.tsx` (Aron, 12-05)
- [x] (776c18b) later · the "From the driver" mark sits inside the document viewer's tab list; screen readers may read it as part of the tabs · `DocumentViewer.tsx` (Dávid, 12-05)
- [x] (`2aac23f`) missing · TRUCK card opens ShipmentDetail, which has no Approve / Refuse vehicle change yet (backend has `POST /shipments/:id/vehicle`, `DELETE /shipments/:id/truck-change`) (Dávid, 12-05)
- [x] missing · Declaration, ShipmentDetail (`6cb9497`), presentation page (`5d1f395`)
- [x] missing · end-to-end check on `/presentation.html`: passes, run by Aron 12-05 01:40 (`PROGRESS.md`, Aron)
- [x] (1e0a6d4) shortcut · a closed shipment still shows its UIT countdown on ShipmentDetail · `ShipmentDetailScreen.tsx` (Aron, 12-05)
- [ ] shortcut · `presentation.html` copies the look C hex values from `tokens.ts` (fonts fixed: Overpass 600 in `public/fonts`) · `frontend/public/presentation.html` (Dávid, 12-05)
- [x] (`6ec9d5f`) shortcut · Declaration XML uses the platform monospace font (no mono token) · `DeclarationScreen.tsx` (Dávid, 12-05)
- [x] shortcut · extract and confirm faked in `web/services/shipments.ts` (`c669263`)
- [x] shortcut · no token refresh on 401: image fetches now refresh and retry once (`71e272a`)
- [ ] shortcut · web tokens in sessionStorage, not encrypted · `services/tokenStorage.ts`
- [x] (71a63fd) shortcut · border crossing picker does not list all 38 · `ReviewScreen.tsx`
- [ ] shortcut · no delivery company field; Inbox shows the town · `InboxScreen.tsx`
- [x] missing · "Use demo document" fails on web · `CaptureScreen.tsx` (`0e4dad0`)
- [x] missing · demo invoice PNG still showed line 2 net 520 kg · `frontend/assets/demo/` (`0e4dad0`)
- [x] (7eb136c: submit refuses a shipment without a driver) shortcut · Approve all sends the card's `ready` ids without re-checking plate + driver on the fresh list (3 s window); server approve checks the driver (`ce95f7f`); a submit check asked of Dominik closes the rest · `InboxScreen.tsx` (Dávid, 12-05)
- [x] (f843934) later · a shipment left in `draft` (capture abandoned) is not shown in the Inbox (Dávid, 12-05)
- [x] shortcut · `services/useMockSync.ts` is an alias of `usePoll` for the driver screens; delete it once they import `usePoll` (Dávid, 12-05) (`8c09cb1`)
- [x] (04b72b4) later · ShipmentDetail shows the UIT as 16 plain characters; ANAF and the driver app show `XXXX-XXXX-XXXX-XXXX` (`7e5ef8a`) (Aron, 12-05)

## Aron (driver Android)

- [ ] shortcut · the APK allows plain http (`usesCleartextTraffic`) so it can reach the laptop's IP on the demo
      hotspot; a real build talks HTTPS only · `frontend/app.config.ts` (Dominik, 12-06)

From the `// shortcut:` comments in `frontend/src` (12-05):
- [x] missing · driver picks their name (no login) and the app uses the backend routes; still mock · `app/services/driver.ts` (`9d4ee89`, `63fdbe9`); now a code login, no names (`38601fd`)
- [x] missing · TRUCK CHANGED button (SHOULD) (`e58fedf`)
- [x] missing · expiry push notification (SHOULD) (`6e78b19`)
- [x] (Dominik 12-06: `app/services/notificationTaps.ts`; trip updates too) later · tapping an expiry reminder opens the app, not that trip (Aron, 12-05)
- [ ] shortcut · trip detail filters the list (no single-trip route) · `TripDetailScreen.tsx`
- [x] missing · CMR / papers photo upload from the driver app (decided 12-05; route asked of Dominik in `HANDOFFS.md`) (Aron, 12-05) (`9b2a608`)
- [x] missing · CMR / aviz photo from the road on an existing trip (route is live, no button on Trip yet) (Aron, 12-05) (`e58fedf`)
- [x] missing · UIT visible without internet: saved trip list on the phone (Dominik, `2c81e00`)
- [ ] later · offline taps (Delivered, Truck changed, Send papers) fail with "Not saved"; a queue
      that sends them when back online would help · `app/services/driver.ts` (Dominik, 12-05)
- [x] (`571ec61`: auto-forget on 404) shortcut · a saved driver the server no longer knows shows "Not found" until the driver taps "Not you?" · `MyTripsScreen.tsx` (Aron, 12-05)
- [ ] shortcut · `fontFamily.bold`, `condensed`, `condensedBold` are kept as names but are all Overpass 600 now (not bold, not condensed); rename when the screens are next touched · `theme/tokens.ts` (Aron, 12-05)
- [x] (Dominik 12-06: the app says them by error code, `app/i18n/driverErrors.ts`, and words the no-UIT reason from `grossKg`) shortcut · in Romanian, texts that come from the server stay English: error messages and the no-UIT reason ("420 kg, 6,200 lei: below both thresholds"); the backend would need a language or codes · `app/i18n/strings.ts` (Aron, 12-05)
- [x] (`78619c0`) later · the operator web app is English only; it can reuse `app/i18n` the same way (Aron, 12-05)
- [x] (`571ec61`: 48 dp now) later · the RO | EN switch is 36 px high, under the 48 dp minimum (seen at 360 px on My trips) · `LanguageSwitch` (Aron, 12-05)
- [ ] later · the Romanian texts were written by Aron's agent; a native speaker should read `app/i18n/strings.ts` (`ro`) once (Aron, 12-05). Dominik's agent proofread them 12-06 ("la noapte" → "diseară", "în loc" → "în schimb", 6 more); still worth a native read
- [ ] shortcut · trip-update notifications (UIT arrived, truck change answered, closed) come from the app's own 3 s check, not a server push: they show while the app is open or briefly in the background, not after it is swiped away · `app/services/expiryNotifications.ts` (Dominik, 12-06)

## Nobody yet

- [ ] missing · app name and tagline: the login still says "HackApp / Hackathon template" (shared `frontend/src/config/project.ts`, PROJECT.md open question 2) (Aron, 12-05)
- [ ] missing · test documents: real (anonymised) foreign invoices and CMRs (`docs/etransport/README.md`)
- [ ] missing · correct CN code for the demo's cement grout line (38245090 is a guess)
- [ ] missing · interview a forwarder: time per declaration, pain, willingness to pay
- [ ] missing · pitch, demo script rehearsal, backup video
- [ ] later · other operation types (TTN 30, IMP 40...), GPS, multi-company accounts, on-phone model
