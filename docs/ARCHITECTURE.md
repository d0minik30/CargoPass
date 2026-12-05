# Architecture

How the template's parts fit together. The product built on it (shipments, ANAF XML,
simulator, driver view) is specified in [PROJECT.md](PROJECT.md) section 2.

A small, generic hackathon template: an Expo Android app, a Node backend,
and an AI model that runs **locally** on the developer's PC by default.

```
 Android phone (Expo)            Windows PC
 ┌──────────────────┐  HTTP/JSON ┌──────────────────────┐  OpenAI-compatible  ┌─────────────────────────┐
 │ screens          │ ─────────▶ │ backend (Fastify)    │ ──────────────────▶ │ LM Studio / Ollama /    │
 │  └ services/ai.ts│   LAN or   │  auth·shipments·ai   │   localhost only    │ llama.cpp  (LFM3 GGUF)  │
 │    runAi(...)    │  hotspot   │  SQLite (data/*.db)  │                     └─────────────────────────┘
 └──────────────────┘            │                      │ ── or ──▶ Claude (AI_PROVIDER=anthropic)
                                 │                      │ ── or ──▶ mock   (AI_PROVIDER=mock, offline)
                                 └──────────────────────┘
```

The phone never talks to a model and holds no AI key. Only the backend
calls the model server, which listens on `localhost` only.

## Backend layers

Every request goes through the same steps:

```
route  ->  guards (authGuard, roleGuard)  ->  zod validation  ->  service (rules)  ->  repo (parameterised SQL)
```

| Folder | What lives there |
|---|---|
| `src/config/` | `project.ts` (PROJECT_NAME), `env.ts` (zod-validated settings; bad config = no start) |
| `src/middleware/` | auth guard (JWT), role guard (`user`, `admin`), AppError, error handler |
| `src/security/` | argon2id passwords, tokens, optional AES-256-GCM field encryption, redaction |
| `src/db/` | schema, one `*.repo.ts` per table, seed script |
| `src/modules/auth/` | register, login, rotating refresh tokens with reuse detection, logout, `/me` |
| `src/modules/shipments/` | the operator's shipments: routes, status rules, field checks |
| `src/modules/drivers/` | `GET /drivers` (drivers have no login) |
| `src/modules/anaf/` | ANAF e-Transport simulator (XSD + Schematron, UIT) |
| `src/modules/ai/` | provider switch, task registry, runner, `/ai/*` routes |

Server-wide hardening (in `app.ts`): helmet headers, CORS closed by default,
rate limits (global, stricter for login/register and AI), a small body limit
(raised only for `POST /ai/run`), `Cache-Control: no-store`, and generic error
answers with details only in the server log.

## Data model

| Table | Columns |
|---|---|
| `users` | id, email (unique), password_hash (argon2id), role (`user` \| `admin`), created_at |
| `refresh_tokens` | id, user_id, token_hash (SHA-256), family_id, expires_at, revoked, created_at |
| `drivers` | id, name (the two demo drivers `d-1`, `d-2`; no login) |
| `shipments` | id, status, driver_id, data (JSON: the rest of the app's `Shipment`), created_at, updated_at |
| `anaf_uploads` | the ANAF simulator's uploads (see `modules/anaf`) |

## How an AI call works

```
phone: runAi("classify", { text, labels })
  -> remoteAiBackend: POST /ai/run { task, input }          (login + 20/min per user)
  -> backend runner (src/modules/ai/runner.ts):
       1. find the task in tasks/index.ts (unknown id -> 400)
       2. validate input with the task's zod schema
       3. redact personal data if the task asks for it
       4. wrap the user text in random delimiter tags (prompt-injection defence)
       5. call the provider with the task's short system prompt + JSON Schema
       6. parse the answer robustly (``` fences, extra text, <think> blocks)
       7. validate with the task's zod output schema; retry once; else 502
  <- { task, output, provider, model, durationMs }
```

Providers (`AI_PROVIDER`):

- `openai-compatible` (default): `fetch` to `AI_BASE_URL/chat/completions`
  with `response_format: json_schema`; if the server answers 400 it retries
  once without it. Photos go as `image_url` data URLs (needs a vision model
  such as LFM3-VL).
- `anthropic`: Claude through the SDK.
- `mock`: each task's own `mock(input)`, offline. Used by all tests.

## Where on-device AI plugs in

`frontend/src/services/ai.ts` defines an `AiBackend` interface with one method,
`run(task, input)`. Today `activeBackend = remoteAiBackend`. Later an
`onDeviceAiBackend` can run the same fine-tuned LFM3 GGUF file on the phone
with llama.rn (EAS development build) and implement the same interface:
screens keep calling `runAi` and do not change. See
[LOCAL-AI.md](LOCAL-AI.md#later-same-model-on-the-phone).
