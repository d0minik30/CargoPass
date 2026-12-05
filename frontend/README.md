# frontend/

Expo SDK 58 · React Native · TypeScript (strict) · React Navigation ·
`expo-secure-store` · `expo-image-picker` · AsyncStorage (theme preference only).
Target: Android (iOS is not broken on purpose, but untested).

First-time setup is in the [root README](../README.md).

## Commands (run inside `frontend/`)

| Command | What it does |
|---|---|
| `npx expo start` | start the dev server; scan the QR code with Expo Go |
| `npx expo start -c` | same, clearing the cache (use after changing `.env`) |
| `npm run typecheck` | TypeScript check of the whole app |
| `npx expo-doctor` | checks that dependency versions match the Expo SDK |

## Pointing the phone at your computer

The app reads the server address from `EXPO_PUBLIC_API_URL` in `frontend/.env`
(see `app.config.ts`).

| Where the app runs | Value |
|---|---|
| Real phone, same Wi-Fi | `http://<computer LAN IP>:3000` - find the IP with `ipconfig` (IPv4 Address) |
| Android emulator | `http://10.0.2.2:3000` (the emulator's name for your computer) |
| Production | `https://your-server.example` - **must be HTTPS** |

The backend must listen on `HOST=0.0.0.0` (the default) to be reachable from
the phone. The Login and Settings screens show a warning whenever the
address is not `https://`.

**Never put an AI key or any other secret in this app.** Everything in
`EXPO_PUBLIC_*` and in the app bundle can be read by anyone who has the app.
The phone talks only to the backend; the backend talks to the AI.

## Folder map

One Expo app with two sides (PROJECT.md §2.7): the **operator web app** (Dávid, runs in the
browser) and the **driver Android app** (Aron). Which side opens is decided at start: Android or
`?pane=driver` → driver, else operator (`src/services/pane.ts`). Shared code stays at `src/`.

```
frontend/
├─ App.tsx                 stacks the providers, shows the navigator
├─ app.config.ts           Expo config; name/slug/package from src/config/project.ts
├─ public/presentation.html  demo page: operator (left) + driver phone (right)
└─ src/
   ├─ web/                 OPERATOR web app (Dávid)
   │  ├─ screens/          Inbox, Capture, Review, Declaration, ShipmentDetail
   │  ├─ logic/            inbox cards, number parsing, field sources, border crossings (+ tests)
   │  ├─ components/       CheckSummary, DocumentViewer, FieldRow, GoodsLineCard, PaperLabel,
   │  │                    SourcePicker, TransportEmailBox
   │  └─ services/         shipments (API), pickPdf, mockSeed
   ├─ app/                 DRIVER Android app (Aron)
   │  ├─ screens/          DriverPicker, MyTrips, TripDetail, SendPapers, tripState (+ test)
   │  └─ services/         driver (API), DriverContext, savedTrips (offline), expiry reminders (+ tests)
   ├─ components/          shared: Screen, AppButton, AppTextField, Card, StateViews, StatusBadge, UitCountdown
   ├─ services/            shared: apiClient, auth, AuthContext, tokenStorage, pane, usePoll, ai, imagePicker
   ├─ screens/             shared: Login, Settings, AI Playground
   ├─ navigation/          RootNavigator (picks the side), route types  (shared file)
   ├─ theme/               tokens.ts: ALL colours, spacing, fonts  (shared file)
   ├─ config/              project.ts (name, ids), api.ts (backend address)  (shared file)
   ├─ utils/               uitValidity (countdown, both sides)
   └─ types.ts             data shapes exchanged with the backend  (shared file)
```

## AI from the app

Screens call one function:

```ts
const { output, durationMs } = await runAi<{ label: string }>("classify", { text, labels: ["bug", "idea"] });
```

`runAi` goes through `remoteAiBackend` (POST /ai/run). A later
`onDeviceAiBackend` (llama.rn running the same LFM3 GGUF file on the phone)
can implement the same `AiBackend` interface in `services/ai.ts` without
touching any screen.

## Security notes

| Feature | Behaviour |
|---|---|
| Token storage | Tokens and the small user object live only in `expo-secure-store` (Android Keystore), `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Nothing secret goes to AsyncStorage. |
| Auto-refresh | A 401 triggers one refresh and one retry. Parallel 401s share the same refresh call, because a refresh token is single-use. If it is rejected, tokens are wiped and Login appears. |
| Idempotent create | New items carry a random `clientRequestId`, so a retried create never makes a duplicate. |
| Photos | Picked photos are compressed, sent without EXIF data, and only to the backend. |

## Limitations

- Expo Go allows plain `http://` for development. A standalone Android build blocks cleartext HTTP by default (use HTTPS in production).
- The list loads the newest 100 items (no paging UI).
