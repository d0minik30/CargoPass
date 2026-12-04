# HouseOfHalTech

PoliHack v.20, AppDev category. Theme: **Zero-Friction Living - Smart Tools
for Everyday Problems**.

> **Starting point:** this repository begins from a generic template
> (login, API client, backend structure and an AI provider switch) that the
> team prepared before the event, with the jury's permission. Everything
> after the first commit was built during PoliHack v.20.

What the template provides:

- **Mobile** (`mobile/`): Expo Android app with login/sign-up, a list +
  detail screen for a generic `items` entity, and an AI playground.
- **Backend** (`backend/`): Fastify + SQLite. Secure auth, generic `items`
  CRUD with owner checks, and an AI module with a task registry.
- **AI**: a **local LFM3 model** on our own laptop (LM Studio) by default;
  Claude and an offline mock are one setting away.
- **Fine-tuning** tools live in the separate [FineTuner](https://github.com/d0minik30/FineTuner) repository.

First hour on the theme: follow [docs/THEME-DAY.md](docs/THEME-DAY.md).

## Stack

| Part | Tech |
|---|---|
| Mobile | Expo SDK 58, React Native, TypeScript, React Navigation, expo-secure-store, expo-image-picker |
| Backend | Node.js 20+, TypeScript, Fastify, SQLite (better-sqlite3), zod, argon2, Vitest |
| AI | OpenAI-compatible API (LM Studio / Ollama / llama.cpp / OpenRouter), Anthropic SDK, mock |

## Run it on Windows

You need: **Node.js 20+** (LTS), **Git**, an **Android phone** with the
**Expo Go** app, and (for real AI) **LM Studio** with an LFM3 model, see
[docs/LOCAL-AI.md](docs/LOCAL-AI.md). Use PowerShell.

### 1. Backend

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run secrets
```

Paste the two printed lines (`DATA_KEY`, `JWT_SECRET`) into `backend/.env`.
Then choose the AI in `.env`:

- No model yet? Set `AI_PROVIDER=mock`. Everything works offline.
- LM Studio running? Keep `AI_PROVIDER=openai-compatible` and set
  `AI_MODEL` to the model id LM Studio shows.

```powershell
npm run seed
npm run dev
```

`npm run seed` prints the demo admin and user passwords **once**; keep them.
Check `http://localhost:3000/health` in a browser: it shows `"status":"ok"`
and the AI provider.

### 2. Find the address the phone will use

The phone and the PC must be on the same network. Two options:

- **Same Wi-Fi** (home): fine when the network lets devices talk to each other.
- **Phone hotspot** (venue Wi-Fi often blocks device-to-device traffic):
  turn on the hotspot on the phone and connect the PC to it.

Then find the PC's address:

```powershell
ipconfig
```

Take the **IPv4 Address** of the Wi-Fi adapter, for example `192.168.1.50`.
The first time `npm run dev` runs, Windows asks whether Node.js may use the
network: allow it on **private** networks (not public).

### 3. Mobile

```powershell
cd mobile
npm install
Copy-Item .env.example .env
```

In `mobile/.env` set `EXPO_PUBLIC_API_URL=http://192.168.1.50:3000` (your
IPv4 address), then:

```powershell
npx expo start -c
```

Scan the QR code with Expo Go. Log in with the seeded user, or create an
account on the login screen. Open **Settings** to check the server address
and whether the AI model is reachable, then try the **AI** tab.

### 4. Tests

```powershell
cd backend
npm run typecheck
npm test
npm run ai:smoke     # with the server running: AI success rate and speed
cd ../mobile
npm run typecheck
```

## Docs

| File | What it is for |
|---|---|
| [docs/THEME-DAY.md](docs/THEME-DAY.md) | Checklist for the first hour after the theme is revealed |
| [docs/LOCAL-AI.md](docs/LOCAL-AI.md) | Set up LFM3 on Windows (LM Studio, Ollama, llama.cpp), safety, troubleshooting |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the parts fit together, data model, how `runAi` works |
| [backend/README.md](backend/README.md) | Backend commands, folder map, API, tests |
| [mobile/README.md](mobile/README.md) | Mobile folder map, `runAi`, security notes |
| [FineTuner](https://github.com/d0minik30/FineTuner) (separate repo) | Build a fine-tuning dataset for LFM3 with a teacher model |
| [scripts/README.md](scripts/README.md) | Helper scripts (secrets, seed, AI smoke test) |

## Security in one paragraph

Secrets live only in `backend/.env` (never committed); the server refuses to
start with weak ones. Passwords are argon2id hashes, tokens are short-lived
and refresh tokens are single-use with theft detection. Every item route
checks ownership on the server. The phone stores tokens only in the Android
Keystore (expo-secure-store) and never holds an AI key. AI output is
validated against a schema before anyone sees it. The model server listens
on `localhost` only.
