# backend/

Node.js 20+ · TypeScript (strict) · Fastify · SQLite (`better-sqlite3`) · zod · argon2 · `@anthropic-ai/sdk` · Vitest.

The project name lives in one place: `src/config/project.ts` (`PROJECT_NAME`).
First-time setup is in the [root README](../README.md).

## Commands (run inside `backend/`)

| Command | What it does |
|---|---|
| `npm run dev` | start the server and restart on file changes |
| `npm test` | run all tests |
| `npm run typecheck` | TypeScript check of `src`, `tests` and `../scripts` |
| `npm run build` then `npm start` | compile to `dist/` and run the compiled server |
| `npm run secrets` | print fresh `DATA_KEY` and `JWT_SECRET` |
| `npm run seed` | create the demo admin and user (`-- --reset` to reset their passwords) |
| `npm run ai:smoke` | with the server running: AI valid-output rate and speed per task |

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
│  │  ├─ schema.ts       CREATE TABLE statements (users, refresh_tokens, items, drivers, shipments)
│  │  ├─ database.ts     opens SQLite (WAL, foreign keys)
│  │  ├─ *.repo.ts       ALL SQL lives here (users, refreshTokens, items, drivers, shipments)
│  │  ├─ demoShipments.ts the 8 demo shipments (same as the app's mockSeed.ts)
│  │  └─ seed.ts         creates the demo admin and user (`-- --reset-shipments` resets shipments)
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
│     ├─ items/          generic example entity: CRUD with an owner check
│     ├─ shipments/      operator's shipments: routes, status rules, field checks
│     └─ ai/             provider switch, task registry, runner, /ai routes
│        ├─ providers/   openai-compatible (local LFM3), anthropic, mock
│        └─ tasks/       one file per AI task (extract, classify)
└─ tests/                Vitest tests (in-memory DB, random keys, mock AI)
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
| `GET /drivers` | anyone (drivers have no login) | `[{ id, name }]` |
| `GET /shipments` | operator, admin | `Shipment[]` (type in `mobile/src/types.ts`), newest first |
| `POST /shipments` | operator, admin | new empty draft → `Shipment` |
| `GET /shipments/:id` | operator, admin | one `Shipment` |
| `PATCH /shipments/:id` | operator, admin | replace `partner`, `goods`, `transport`, `route` (until sent to ANAF; re-runs field checks; `ready` → `needs_review`) and/or `driverId` (until delivered) |
| `POST /shipments/:id/documents` | operator, admin | `{ kind: invoice\|cmr\|aviz, uri }` (draft, needs_review) |
| `POST /shipments/:id/approve` | operator, admin | `needs_review` → `ready`; 409 if a check is an error |
| `GET /items` | logged in | user: own items; admin: all |
| `POST /items` | logged in | `{title, status?, data?, clientRequestId?}` (idempotent with `clientRequestId`) |
| `GET /items/:id` | owner, admin | one item |
| `PATCH /items/:id` | owner, admin | change `title`, `status` and/or `data` |
| `DELETE /items/:id` | owner, admin | delete the item |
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

## Tests

| File | Proves |
|---|---|
| `crypto.test.ts` | round trip, unique IVs, tamper detection, row binding, wrong key |
| `redaction.test.ts` | every redaction type + adversarial cases (zero-width, full-width, defanged, obfuscated) |
| `auth.test.ts` | register (user role only), login leaks nothing, strict JWT checks, refresh rotation, **reuse revokes the family**, rate limits |
| `items.test.ts` | CRUD, validation, idempotent create, JSON `data` |
| `rbac.test.ts` | **user A cannot read/change/delete user B's item**, admin sees all, role guard, 401 everywhere without a token |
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
