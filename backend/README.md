# backend/

Node.js 20+ · TypeScript (strict) · Fastify · SQLite (`better-sqlite3`) · zod · argon2 · `@anthropic-ai/sdk` · Vitest.

The project name lives in one place: `src/config/project.ts` (`PROJECT_NAME`).
First-time setup is in the [root README](../README.md).

## Commands (run inside `backend/`)

| Command | What it does |
|---|---|
| `npm run dev` | start the server and restart on file changes |
| `npm test` | run all tests |
| `npm run typecheck` | TypeScript check of `src`, `tests`, `eval` and `../scripts` |
| `npm run build` then `npm start` | compile to `dist/` and run the compiled server |
| `npm run secrets` | print fresh `DATA_KEY` and `JWT_SECRET` |
| `npm run seed` | create the demo admin and user (`-- --reset` to reset their passwords) |
| `npm run ai:smoke` | with the server running: AI valid-output rate and speed per task |
| `npm run ai:accuracy` | document reading on the samples in `eval/extract/` with the configured model: right / empty / wrong per field (`-- --case PDF`, `-- --all`) |

## Folder map

```
backend/
├─ .env.example          every setting, explained
├─ Dockerfile            non-root image, healthcheck
├─ docker-compose.yml    restart policy, volume for the database
├─ src/
│  ├─ server.ts          entry point: load config, open DB, pick AI, listen
│  ├─ app.ts             builds Fastify: helmet, CORS, rate limit, routes
│  ├─ context.ts         the shared bundle {config, db, modelCall} passed everywhere
│  ├─ config/
│  │  ├─ project.ts      PROJECT_NAME (rename here on theme day)
│  │  └─ env.ts          validates env with zod; fails fast on weak/missing secrets
│  ├─ db/
│  │  ├─ schema.ts       CREATE TABLE statements (users, refresh_tokens, drivers, shipments, anaf_uploads)
│  │  ├─ database.ts     opens SQLite (WAL, foreign keys)
│  │  ├─ *.repo.ts       ALL SQL lives here (users, refreshTokens, drivers, shipments, anaf)
│  │  └─ seed.ts         creates the admin and user logins (`-- --driver "Name"` adds a driver)
│  ├─ security/
│  │  ├─ crypto.ts       optional AES-256-GCM field encryption with DATA_KEY
│  │  ├─ passwords.ts    argon2id hash/verify
│  │  ├─ tokens.ts       JWT access tokens, refresh tokens, constant-time compare
│  │  └─ redaction.ts    removes personal data and secrets before an AI call
│  ├─ middleware/
│  │  ├─ authGuard.ts    who are you? (verifies the access token)
│  │  ├─ roleGuard.ts    are you allowed? (roles: user, admin)
│  │  ├─ errors.ts       AppError + input validation helper
│  │  └─ errorHandler.ts generic error answers, details only in the log
│  └─ modules/
│     ├─ auth/           register, login, refresh rotation + reuse detection, logout, /me
│     ├─ shipments/      operator's shipments: routes, status rules, field checks
│     └─ ai/             provider switch, task registry, runner, /ai routes
│        ├─ providers/   openai-compatible (local LFM3), anthropic, mock
│        └─ tasks/       one file per AI task (extract, classify)
├─ eval/extract/         reading samples with known answers + `npm run ai:accuracy` (all fictitious)
└─ tests/                Vitest tests (in-memory DB, random keys, test data `fixtures.ts`, test AI `mockAi.ts`)
```

Each module has up to three files: `*.routes.ts` (HTTP: guards → validate →
call service), `*.service.ts` (the rules), `*.schema.ts` (zod input shapes).

## API

| Method & path | Who | What |
|---|---|---|
| `GET /health` | anyone | liveness check |
| `POST /auth/register` | anyone (5/min per IP) | email + password (min. 12) → new `user` + tokens |
| `POST /auth/login` | anyone (5/min per IP) | email + password → access + refresh token |
| `POST /auth/refresh` | anyone with a refresh token | rotate tokens |
| `POST /auth/logout` | anyone with a refresh token | revoke the session |
| `GET /me` | logged in | current user |
| `GET /drivers` | anyone (drivers have no login) | `[{ id, name }]` (empty on a new database) |
| `POST /drivers` | operator, admin | `{ name }` (2–80 chars) → 201 `{ id, name }`; the app starts with no drivers |
| `GET /drivers/:driverId/trips` | anyone | that driver's `DriverTrip[]` (status `ready` and later, plus papers they sent: `draft` / `needs_review`; no prices, no supplier); `declarationNeeded` per trip (`required: false` = no UIT needed) |
| `POST /drivers/:driverId/shipments` | anyone (AI rate limit) | `{ plate }` "Send papers" at loading: 201 + `DriverTrip` of a new `draft` with that driver and truck (`fromDriver: true`); 404 unknown driver, 409 `TOO_MANY_PAPERS` (5 waiting in the office) |
| `POST /drivers/:driverId/trips/:tripId/delivered` | anyone | `declared` → `delivered` (or `ready` → `delivered` when no UIT is needed), returns the `DriverTrip`; 404 for another driver's trip, 409 without a UIT when one is needed, 409 `TRUCK_CHANGE_PENDING` while the office has not answered a truck change |
| `POST /drivers/:driverId/trips/:tripId/documents` | anyone (AI rate limit, photo body limit) | `{ kind: invoice\|cmr\|aviz, imageBase64 }`: on the driver's own papers (draft / in review) the photo is a document the office reads and declares (`byDriver: true`); on a trip past review a CMR / aviz from the road (`fromRoad: true`, not in the XML; invoice 400); returns the `DriverTrip` (`documentCount`); 404 another driver's trip or an office draft, 409 closed |
| `POST /drivers/:driverId/trips/:tripId/truck-change` | anyone | `{ plate }` (spaces/dashes removed, capitals): sets `truckChange` on a `declared` trip for the office; 409 other status or same plate |
| `GET /shipments` | operator, admin | `Shipment[]` (type in `frontend/src/types.ts`), newest first |
| `POST /shipments` | operator, admin | new empty draft → `Shipment` |
| `GET /shipments/:id` | operator, admin | one `Shipment` |
| `PATCH /shipments/:id` | operator, admin | replace `partner`, `goods`, `transport`, `route` (until sent to ANAF; re-runs field checks; `ready` → `needs_review`) and/or `driverId` (until delivered) |
| `POST /shipments/:id/documents` | operator, admin | `{ kind: invoice\|cmr\|aviz, imageBase64 }` (a real JPEG/PNG/WebP/GIF, up to `AI_MAX_BODY_BYTES`), `{ kind, pdfBase64 }` (a real PDF, else 400 `UNSUPPORTED_FILE`; served back as `application/pdf`) or `{ kind, uri }`; optional `number`, `date` (draft, needs_review); optional `source`: buyer \| supplier \| carrier \| office (who handed it in); each document gets `source`, `addedBy`, `addedAt` |
| `GET /shipments/:id/documents/:documentId/image` | operator, admin | the stored photo (the document's `uri`) |
| `DELETE /shipments/:id/documents/:documentId` | operator, admin | removes one document and its stored file (draft / needs_review, else 409 `WRONG_STATUS`; 404 unknown); fields already read are kept; returns the `Shipment` |
| `POST /shipments/:id/approve` | operator, admin | re-runs the checks (incl. the live ANAF lookup); `needs_review` → `ready`; 409 `HAS_ERRORS` if a check is an error, 409 `NO_DRIVER` if no driver is assigned |
| `POST /shipments/:id/submit` | operator, admin | `ready` (driver assigned, else 409 `NO_DRIVER`) → ANAF (simulator) → `declared` with `uit`, `uitStartDate` (= transport date), `uitValidityDays` 15; refused → `needs_review` with ANAF's messages as `anaf` checks; 502 if ANAF is down. Waits up to 15 s; still busy → stays `submitted`, call again to re-check; 409 `NOT_NEEDED` below 500 kg and 10,000 lei (no UIT wasted) |
| `POST /shipments/:id/confirm` | operator, admin | `{ kind: full\|partial\|rejected, note? }`: sends ANAF's `confirmare` for the UIT; `delivered` → `closed` with `confirmation`; 409 if not delivered or ANAF refuses, 502 if ANAF is down | ANAF still busy → 504; calling again only waits for that upload (sent once); no UIT needed: closes at once, nothing sent to ANAF |
| `POST /shipments/:id/request` | operator, admin | `{ text (≤ 20,000), source?: buyer\|supplier\|carrier\|office }`: stores the buyer's transport e-mail as `transportRequest` (empty text removes it); draft / needs_review |
| `POST /shipments/:id/extract` | operator, admin | reads every stored photo, each PDF's text and the transport e-mail with the AI task `shipment-extract` (needs the model), merges CMR > e-mail > invoice into the fields, maps the border name to ANAF's code, runs the checks; `draft`/`needs_review` → `needs_review`; 409 `NO_PHOTOS` (nothing to read) / `NO_TEXT` (only scanned PDFs) / wrong status, 502 bad AI output, AI rate limit per user |
| `POST /shipments/:id/vehicle` | operator, admin | `{ plate?, note? }` (plate left out = the driver's `truckChange`): sends ANAF's `modifVehicul` for the UIT; then `transport.plate` = new plate, `truckChange` = null, same UIT; 409 not declared / same plate / ANAF refused, 502 ANAF down; 504 busy: calling again only waits (sent once) |
| `DELETE /shipments/:id/truck-change` | operator, admin | refuses the driver's truck change (nothing to ANAF); 409 if there is none |
| `GET /exchange-rates/:currency?date=` | operator, admin | `{ currency, rate, date }`: lei per unit, BNR reference rate of that day or the latest earlier; 404 none / BNR silent |
| `GET /shipments/:id/xml` | operator, admin | `{ xml, valid, errors }`: ANAF v2 XML (op 10); errors = our field checks + ANAF's XSD + ANAF's business rules |
| `GET /ai/tasks` | logged in | `[{id, description, acceptsImage}]` |
| `POST /ai/run` | logged in (20/min per user, 6 MB body) | `{task, input}` → `{task, output, provider, model, durationMs}` |
| `GET /ai/health` | logged in | `{provider, model, reachable}` |

An item is `{ id, ownerId, title, status, data, createdAt, updatedAt }`;
`data` is any JSON object (max. 16 000 characters) for theme-specific fields.

Errors always look like `{ "error": { "code": "...", "message": "..." } }`.
Useful codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
`INVALID_CREDENTIALS`, `INVALID_REFRESH_TOKEN`, `EMAIL_TAKEN`, `RATE_LIMITED`,
`UNKNOWN_TASK`, `UNSUPPORTED_IMAGE`, `AI_OUTPUT_INVALID`, `AI_UNAVAILABLE`,
`AI_TIMEOUT`, `AI_BUSY`, `AI_REFUSED`.

Every edit, document reading, approve and submit re-runs all checks (`modules/shipments/runChecks.ts`)
and sets `declarationNeeded`: `{ required, reason }` (over 500 kg or over 10,000 lei), or `null`
while weights/values are missing. A Romanian carrier's CUI is checked live in ANAF's public
register (`COMPANY_LOOKUP=anaf`, the default; `off` skips it). ANAF not answering gives a
warning, never an error. Values in another currency are converted to lei at BNR's reference
rate of the document's date (`EXCHANGE_RATES=bnr`, the default; `off` leaves them to the operator).

## Tests

| File | Proves |
|---|---|
| `crypto.test.ts` | round trip, unique IVs, tamper detection, row binding, wrong key |
| `redaction.test.ts` | every redaction type + adversarial cases (zero-width, full-width, defanged, obfuscated) |
| `auth.test.ts` | register (user role only), login leaks nothing, strict JWT checks, refresh rotation, **reuse revokes the family**, rate limits |
| `documents.test.ts` | photo stored and served unchanged, operators only, non-images refused, big photos accepted; a page removed with its file, wrong status / unknown id / no login refused |
| `drivers.test.ts` | driver list, `POST /drivers` (office only, name checked), a new database starts empty and an old one loses its demo rows, own trips only, no prices/supplier, Delivered once and only on a declared trip |
| `confirm.test.ts` | confirmation XML passes ANAF's rules, delivered → closed, wrong status, ANAF down |
| `extraction.test.ts`, `extract.test.ts` | reading contract, invoice + CMR merge and warnings; extract fills a draft, needs a photo, uses the AI task when registered, refuses bad output |
| `declarationRule.test.ts` | 500 kg / 10,000 lei thresholds with the reason, unknown goods → no answer, high-risk goods named, recomputed on edit |
| `cui.test.ts`, `companyLookup.test.ts` | CUI check digit; ANAF register answer → found / inactive / not found, ANAF down → warning, cache, unknown CUI blocks approval |
| `sources.test.ts` | where papers and fields come from: office upload source + who/when, driver loading / road photos, the paper each field was read from, an edit marks only changed fields, older documents |
| `noUit.test.ts` | no UIT needed: submit 409 `NOT_NEEDED`, the trip is on the driver's phone with the reason, Delivered without a UIT, confirm closes without ANAF; a load that needs a UIT cannot be delivered before it |
| `extractInputs.test.ts` | PDF stored and read by its text, non-PDF / two files refused, scanned PDF warned; the transport e-mail stored and read (trailer, border → code, sources), trailer kept on edit and in the XML; CMR > e-mail > invoice, mismatch warnings, an operator's border pick kept, ambiguous names asked; border names → codes |
| `readingChecks.test.ts` | PDF text keeps columns (fixture: 40 / 27,608 / 1 104,32, "Poids total"); a copied legend entry kept only when the legend agrees; quantity × unit price check; no currency is not lei; supplier country from the VAT prefix; terms pages not sent, weight found in the text, VAT format per country, supplier = buyer flagged, test accepts the key or its code |
| `extractScore.test.ts` | accuracy harness scoring: right / empty / wrong, plates and codes whatever the spacing, numbers to the cent, `*`, derived `@` values |
| `invoiceGoods.test.ts` | phase 1 extract: Romanian goods name (capitals, no diacritics) else the line's text, NC legend key → code, 10 → 8 digits, grouping by NC code, total weight on one row, net = gross flagged, lines vs invoice total, pages of one invoice merged, a second invoice not used |
| `driverPapers.test.ts` | driver starts papers with their truck, sends invoice + CMR, office reads them (CMR plate wins, warning names the driver's), declared in the XML; other driver / office draft 404; cap of 5 open papers |
| `driverPhotos.test.ts` | driver photo onto the shipment, counted, not in the XML; own open trip only, images only |
| `vehicle.test.ts` | modifVehicul XML passes ANAF's rules; report → send → new plate, same UIT; refuse; Delivered waits for the office's answer; wrong status/plate; ANAF down |
| `bnrRates.test.ts` | BNR XML with multipliers, weekend and early-January fallback, BNR down, one fetch per year, EUR invoice → lei, `/exchange-rates` |
| `textFallbacks.test.ts` | code fills only empty fields: one foreign VAT (grouped digits; not an IBAN, not RO), e-mail plates (`/`, `remorcă`), carrier VAT + name, labelled date, weight in other languages; a supplier read as the RO buyer → the foreign company (a Romanian supplier left alone) |
| `shipmentExtract.test.ts` | AI task: strict output schema, photo + document type sent, fenced answer read, retry then refuse, `/extract` with a real-shaped model |
| `anafMessage.test.ts` | busy ANAF: confirmation / vehicle change sent once, the retry applies what was sent, a refusal frees a new send |
| `borderSide.test.ts` | border crossing vs supplier country, non-EU border, port, unknown code |
| `submit.test.ts` | UIT from the simulator, ANAF refusal → review, busy ANAF, ANAF down, double click uploads once |
| `declaration.test.ts` | XML passes ANAF's XSD + Schematron (demo documents, clean seeds), field errors, approve re-check, unit/county lookups |
| `shipments.test.ts` | demo data, list/read/create/edit/approve, field checks, status rules, no client-set status |
| `rbac.test.ts` | role guard, role read from the database, 401 everywhere without a token |
| `ai.runner.test.ts` | fake provider: valid JSON, fences, extra text, retry once, fail safely, redaction, delimiters |
| `ai.openai.test.ts` | local HTTP server: request shape, Bearer only with a key, image part, 400 → retry without `response_format` |
| `ai.routes.test.ts` | login required, unknown task, mock end to end, photo body limit, per-user rate limit |
| `hardening.test.ts` | weak/missing secrets stop startup, security headers, body limit, generic errors |

## AI providers (`AI_PROVIDER`)

- **`openai-compatible`** (default) → plain `fetch` to `AI_BASE_URL/chat/completions`:
  a local LFM3 model in LM Studio, Ollama or llama.cpp, or OpenRouter. Asks for
  strict `json_schema` output and retries once without it if the server answers 400.
- **`anthropic`** → Claude via the SDK (`ANTHROPIC_API_KEY`, `AI_MODEL`).
- **`mock`** → offline; each task's `mock(input)` answers. Used by the tests.

A wrong setting stops the server at startup. Add AI features as task files
in `src/modules/ai/tasks/` and list them in `tasks/index.ts`.

## Docker

```bash
docker compose up -d --build
docker compose run --rm api node dist/db/seed.js
```

The container runs as a non-root user with a read-only filesystem; the
database is on the `hackapp-data` volume. Put a TLS reverse proxy in front
for production and set `TRUST_PROXY=true`.
