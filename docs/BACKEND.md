# Backend: how the pipeline works, what is built, what is left

Dominik's living checklist for the backend. Read this to understand the pipeline end to end.
Updated in the same push as every backend phase: tick `[x]` with the commit when done.
Route details and status codes: `backend/README.md`. Shortcuts and gaps: `docs/GAPS.md`.

## 1. The pipeline in one picture

```
 operator (web, Dávid)                          backend                                  ANAF
 ─────────────────────                          ───────                                  ────
 New shipment ───────────────▶ POST /shipments                 → draft
 Photo of invoice / CMR ─────▶ POST /shipments/:id/documents   → photo stored (SQLite BLOB)
 "Read documents" ───────────▶ POST /shipments/:id/extract     → AI reads each photo,
                                                                 invoice + CMR merged,
                                                                 all checks run → needs_review
 Fix fields by hand ─────────▶ PATCH /shipments/:id            → checks run again (incl. live
                                                                 ANAF lookup of the carrier CUI,
                                                                 "declaration needed?")
 Approve ────────────────────▶ POST /shipments/:id/approve     → ready (only if no errors)
 (optional) see the XML ─────▶ GET  /shipments/:id/xml         → XML + ANAF XSD/rules result
 Send to ANAF ───────────────▶ POST /shipments/:id/submit      → submitted ──upload XML──▶ simulator
                                                                 waits for the verdict ◀── UIT
                                                               → declared (UIT, 15 days)
 Pick driver ────────────────▶ PATCH /shipments/:id {driverId}

 driver (Android, Aron)
 ──────────────────────
 Pick own name ──────────────▶ GET  /drivers
 See trips + UIT ────────────▶ GET  /drivers/:driverId/trips   (no prices, no supplier)
 "Delivered" ────────────────▶ POST /drivers/:driverId/trips/:tripId/delivered → delivered

 operator again
 Confirm goods ──────────────▶ POST /shipments/:id/confirm     ──confirmare XML──▶ simulator
                                 full | partial | rejected     → closed
```

Statuses: `draft → needs_review → ready → submitted → declared → delivered → closed`.
Every change adds an audit line (who, when, what) to the shipment.

## 2. Where each step lives (`backend/src`)

| Step | File | What it does |
|---|---|---|
| Routes | `modules/shipments/shipments.routes.ts` | guard (operator login) → zod validation → service |
| Create, edit, photos, approve, XML | `modules/shipments/shipments.service.ts` | status rules, audit lines |
| Reading contract + merge | `modules/shipments/extraction.ts` | what the AI must return per photo; invoice wins supplier/goods, CMR wins transport/address; weight + currency warnings; demo values |
| Read photos | `modules/shipments/extract.ts` | runs AI task `shipment-extract` (or demo values) on every photo, then checks |
| All checks, one call | `modules/shipments/runChecks.ts` | field checks + live ANAF lookup of the carrier's CUI + "declaration needed?"; used by edit, read, approve, submit |
| Field checks | `modules/shipments/shipments.checks.ts` | every required field, CUI check digit, border crossing side: error / warning / ok |
| Declaration needed? | `modules/shipments/declarationRule.ts` | over 500 kg OR over 10,000 lei → needed, with the reason; names high-risk goods |
| Company register | `modules/companies/` | CUI check digit (`cui.ts`); ANAF public register lookup, cached a day (`companyLookup.ts`, `COMPANY_LOOKUP=anaf\|off`) |
| ANAF XML | `modules/shipments/declaration.ts` | builds the e-Transport v2 XML (op 10 = intra-EU purchase) and the `confirmare` XML |
| Send to ANAF | `modules/shipments/submit.ts` | upload → poll status → store UIT; ANAF refusal → back to review |
| Confirm delivery | `modules/shipments/confirm.ts` | `confirmare` for the UIT → closed |
| Driver routes | `modules/drivers/` | trip list without prices, Delivered tap |
| ANAF simulator | `modules/anaf/` (Krisztian) | validates with ANAF's real XSD + Schematron, gives UITs |
| AI tasks | `modules/ai/tasks/` (Roby) | the model call; `shipment-extract` plugs into `/extract` |
| Database | `db/schema.ts`, `db/*.repo.ts` | SQLite: users, drivers, shipments (JSON), document_images, anaf_uploads |
| Demo data | `db/demoShipments.ts` | 8 shipments incl. `s-demo` with planted mistakes + photos |

## 3. Built

- [x] Shipments table + 8 demo shipments: `21fef56`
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
- [x] "Is a declaration needed?" rule (500 kg / 10,000 lei, high-risk goods named): `49bd1fb`
- [x] Validators: CUI check digit `0cf4985`, live ANAF company lookup `a610d61`, border crossing
      vs supplier country `8f9e22d`, lines vs document total `51be410`
- [x] Team tracking files (PROGRESS, HANDOFFS, GAPS): `7ce77f9`, `a11fb76`, `d66cf64`

## 4. Left

MUST (hackathon scope, `PROJECT.md` §2): all built. To try once on a laptop with internet:
- [ ] The live ANAF lookup with a real CUI (`COMPANY_LOOKUP=anaf`; this container cannot reach ANAF)

SHOULD:
- [ ] BNR exchange rate: EUR invoices → lei at the invoice date's rate
- [ ] `POST /shipments/:id/vehicle`: truck change (`modifVehicul`)

Waiting on others (no backend work):
- [ ] Roby registers AI task `shipment-extract` → `/extract` reads real photos

Shortcuts to revisit after the hackathon: `docs/GAPS.md`, section Dominik.
