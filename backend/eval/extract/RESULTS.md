# Shipment extraction test log · 5 December 2026

Ministral 3B answered **59/69 checks correctly (86%)** on the first full run and **60/69 (87%)** on the repeat. Both used LM Studio with `AI_PROVIDER=openai-compatible` and `AI_MODEL=mistralai/ministral-3-3b`. The same prompt and four fictitious documents were used throughout. The only check that changed verdict was the German invoice’s truck plate.

## Recorded runs

The extraction runs used revision `003b385`. Each score counts fields and derived checks against [cases.json](cases.json). The two single-document runs repeat samples from the full evaluation.

| Run | Samples | Right / checked | Empty | Wrong | Accuracy |
|---|---|---:|---:|---:|---:|
| E-mail smoke test | Romanian transport e-mail | 10/10 | 0 | 0 | 100% |
| First full run | All four | 59/69 | 4 | 6 | 86% |
| PDF diagnostic | French invoice | 18/25 | 3 | 4 | 72% |
| Full repeat with field output | All four | 60/69 | 4 | 5 | 87% |

| Run | Document | Right | Empty | Wrong | Elapsed |
|---|---|---:|---:|---:|---:|
| E-mail smoke test | Romanian e-mail | 10 | 0 | 0 | 3.8 s |
| First full run | German invoice photo | 19 | 1 | 2 | 12.3 s |
| First full run | CMR photo | 12 | 0 | 0 | 5.9 s |
| First full run | French PDF invoice | 18 | 3 | 4 | 7.7 s |
| First full run | Romanian e-mail | 10 | 0 | 0 | 3.0 s |
| PDF diagnostic | French PDF invoice | 18 | 3 | 4 | 9.1 s |
| Full repeat | German invoice photo | 20 | 1 | 1 | 6.5 s |
| Full repeat | CMR photo | 12 | 0 | 0 | 5.8 s |
| Full repeat | French PDF invoice | 18 | 3 | 4 | 7.9 s |
| Full repeat | Romanian e-mail | 10 | 0 | 0 | 2.9 s |

**German invoice.** The first run returned `ABC 123` for `HU ABC 123`. The repeat returned the full plate. The supplier country stayed empty. The currency changed from `EUR` to `LEI`. The evaluator requires `RON`.

**French invoice.** All three readings had the same seven misses. The footer codes were read correctly, but the model copied each entire mapping into the product’s NC field. The backend then returned three declaration rows where two were expected, and both scored row codes were empty. The model also read the first quantity as 1 instead of 40 and missed the 640 kg total. All three raw product lines were present. The PDF reader printed `Indexing all PDF objects` and completed the reads.

## Full repeat by field

The verdicts below come from the harness. A `*` expectation accepts a populated value. An expected `null` read as `null` passes. Fields beginning with `@` are computed by the backend. In the PDF-only diagnostic, the name for `goods.0.nameRo` was `SUSPENSII LUNA LAITON`. Both that value and the shorter value below passed the wildcard check.

### German invoice photo

| Field | Expected | Read | Verdict |
|---|---|---|---|
| `supplier.name` | `"Fliesen Weber GmbH"` | `"Fliesen Weber GmbH"` | right |
| `supplier.country` | `"DE"` | `null` | empty |
| `supplier.taxId` | `"DE287451903"` | `"DE287451903"` | right |
| `document.number` | `"RE-2026-04417"` | `"RE-2026-04417"` | right |
| `document.date` | `"2026-12-05"` | `"2026-12-05"` | right |
| `goods.length` | `2` | `2` | right |
| `goods.0.ncCode` | `"69072100"` | `"69072100"` | right |
| `goods.0.netKg` | `720` | `720` | right |
| `goods.0.grossKg` | `740` | `740` | right |
| `goods.0.value` | `9800` | `9800` | right |
| `goods.0.currency` | `"RON"` | `"LEI"` | wrong |
| `goods.0.nameRo` | `"*"` | `"PLACI CERAMICE PENTRU PARDOSEALA"` | right |
| `goods.1.ncCode` | `null` | `null` | right |
| `goods.1.netKg` | `480` | `480` | right |
| `goods.1.grossKg` | `500` | `500` | right |
| `goods.1.value` | `3100` | `3100` | right |
| `totalGrossKg` | `1240` | `1240` | right |
| `totalValue` | `12900` | `12900` | right |
| `transport.plate` | `"HU ABC 123"` | `"HU ABC 123"` | right |
| `transport.carrierName` | `"Transcarpat SRL"` | `"Transcarpat SRL"` | right |
| `deliveryAddress` | `"Str. Fabricii 12, Cluj-Napoca"` | `"Str. Fabricii 12, Cluj-Napoca"` | right |
| `@rows.length` | `2` | `2` | right |

### CMR photo

| Field | Expected | Read | Verdict |
|---|---|---|---|
| `supplier.name` | `"Fliesen Weber GmbH"` | `"Fliesen Weber GmbH"` | right |
| `supplier.country` | `"DE"` | `"DE"` | right |
| `document.number` | `"CMR-26-90812"` | `"CMR-26-90812"` | right |
| `transport.plate` | `"HU ABC 123"` | `"HU ABC 123"` | right |
| `transport.carrierName` | `"Transcarpat SRL"` | `"Transcarpat SRL"` | right |
| `transport.carrierCountry` | `"RO"` | `"RO"` | right |
| `transport.carrierCode` | `null` | `null` | right |
| `transport.date` | `"2026-12-05"` | `"2026-12-05"` | right |
| `deliveryAddress` | `"Str. Fabricii 12, Cluj-Napoca"` | `"Str. Fabricii 12, Cluj-Napoca"` | right |
| `goods.length` | `2` | `2` | right |
| `goods.1.grossKg` | `460` | `460` | right |
| `totalGrossKg` | `1180` | `1180` | right |

### French PDF invoice

| Field | Expected | Read | Verdict |
|---|---|---|---|
| `supplier.name` | `"Atelier Lumière Demo SARL"` | `"Atelier Lumière Demo SARL"` | right |
| `supplier.country` | `"FR"` | `"FR"` | right |
| `supplier.taxId` | `"FR00999999999"` | `"FR00999999999"` | right |
| `document.number` | `"FA-2026-1187"` | `"FA-2026-1187"` | right |
| `document.date` | `"2026-12-01"` | `"2026-12-01"` | right |
| `goods.length` | `3` | `3` | right |
| `goods.0.ncCode` | `"A"` | `"A -> 9405114090"` | wrong |
| `goods.0.quantity` | `40` | `1` | wrong |
| `goods.0.value` | `1104.32` | `1104.32` | right |
| `goods.0.currency` | `"EUR"` | `"EUR"` | right |
| `goods.0.netKg` | `null` | `null` | right |
| `goods.0.grossKg` | `null` | `null` | right |
| `goods.0.nameRo` | `"*"` | `"SUSPENSII LUNA"` | right |
| `goods.1.value` | `812.5` | `812.5` | right |
| `goods.2.ncCode` | `"B"` | `"B -> 8504408300"` | wrong |
| `goods.2.quantity` | `60` | `60` | right |
| `goods.2.value` | `540` | `540` | right |
| `ncLegend.0.code` | `"9405114090"` | `"9405114090"` | right |
| `ncLegend.1.code` | `"8504408300"` | `"8504408300"` | right |
| `totalGrossKg` | `640` | `null` | empty |
| `totalValue` | `2456.82` | `2456.82` | right |
| `transport.plate` | `null` | `null` | right |
| `@rows.length` | `2` | `3` | wrong |
| `@rows.0.ncCode` | `"94051140"` | `null` | empty |
| `@rows.1.ncCode` | `"85044083"` | `null` | empty |

### Romanian transport e-mail

| Field | Expected | Read | Verdict |
|---|---|---|---|
| `transport.plate` | `"CJ 12 DEM"` | `"CJ 12 DEM"` | right |
| `transport.trailerPlate` | `"CJ 34 DEM"` | `"CJ 34 DEM"` | right |
| `transport.carrierName` | `"Trans Demo Logistic SRL"` | `"Trans Demo Logistic SRL"` | right |
| `transport.carrierCountry` | `"RO"` | `"RO"` | right |
| `transport.carrierCode` | `"RO 12345678"` | `"RO12345678"` | right |
| `transport.date` | `"2026-12-03"` | `"2026-12-03"` | right |
| `deliveryAddress` | `"Str. Exemplu 1, Cluj-Napoca"` | `"Str. Exemplu 1, Cluj-Napoca"` | right |
| `borderCrossing` | `"*"` | `"Nădlac 2"` | right |
| `@border` | `37` | `37` | right |
| `goods.length` | `0` | `0` | right |

## XML file readback

Two earlier local smoke checks used PowerShell to read generated XML files. `ministral-test.xml` contained model `Ministral` and status `OK`. The sample `shipment-test.xml` contained the sender, receiver, product, quantity (100), weight (250 kg), and vehicle number. Those checks confirmed readable output files. ANAF schema validation was outside their scope.

## Repository checks

Before the baseline was pushed as `7b6b676`, both the frontend and backend TypeScript checks passed. Vitest passed **265 tests in 34 files**, in **7.22 s**. An earlier backend check also passed all 265 tests in 7.40 s. During preparation of this log, both typechecks passed again and the same 265 tests passed in 11.38 s. The suite timings below are from the 7.22 s run.

| Backend suite | Tests passed | Elapsed |
|---|---:|---:|
| `ai.openai.test.ts` | 6 | 59ms |
| `ai.routes.test.ts` | 8 | 795ms |
| `ai.runner.test.ts` | 10 | 14ms |
| `anaf.test.ts` | 31 | 5476ms |
| `anafMessage.test.ts` | 3 | 937ms |
| `auth.test.ts` | 17 | 1354ms |
| `bnrRates.test.ts` | 6 | 525ms |
| `borderSide.test.ts` | 3 | 28ms |
| `companyLookup.test.ts` | 6 | 680ms |
| `confirm.test.ts` | 4 | 659ms |
| `crypto.test.ts` | 7 | 9ms |
| `cui.test.ts` | 4 | 22ms |
| `declaration.test.ts` | 8 | 787ms |
| `declarationRule.test.ts` | 4 | 436ms |
| `demoDates.test.ts` | 1 | 49ms |
| `documents.test.ts` | 5 | 473ms |
| `driverPapers.test.ts` | 5 | 734ms |
| `driverPhotos.test.ts` | 2 | 408ms |
| `drivers.test.ts` | 5 | 462ms |
| `extract.test.ts` | 4 | 518ms |
| `extractInputs.test.ts` | 21 | 1097ms |
| `extraction.test.ts` | 6 | 16ms |
| `extractScore.test.ts` | 2 | 6ms |
| `hardening.test.ts` | 13 | 805ms |
| `invoiceGoods.test.ts` | 6 | 7ms |
| `noUit.test.ts` | 2 | 462ms |
| `rbac.test.ts` | 3 | 490ms |
| `redaction.test.ts` | 19 | 25ms |
| `shipmentExtract.test.ts` | 5 | 516ms |
| `shipments.test.ts` | 10 | 680ms |
| `sources.test.ts` | 3 | 454ms |
| `submit.test.ts` | 7 | 1320ms |
| `testCases.test.ts` | 24 | 508ms |
| `vehicle.test.ts` | 5 | 805ms |

## Repeat the checks

From the repository root in PowerShell, with the backend configured for the local model:

```powershell
npm.cmd --prefix backend run ai:accuracy -- --case e-mail
npm.cmd --prefix backend run ai:accuracy
npm.cmd --prefix backend run ai:accuracy -- --case PDF --all
npm.cmd --prefix backend run ai:accuracy -- --all
```

The accuracy harness exits with code 1 when a field is wrong or a sample call fails. The application checks can be run separately:

```powershell
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix backend run typecheck
npm.cmd --prefix backend test
```
