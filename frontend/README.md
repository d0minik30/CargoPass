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

A minimal skeleton, meant to be redesigned on theme day.

```
frontend/
├─ App.tsx                 stacks the providers, shows the navigator
├─ app.config.ts           Expo config; name/slug/package from src/config/project.ts
├─ index.ts                registers App (Expo template file)
└─ src/
   ├─ config/
   │  ├─ project.ts        app name, slug, package id, brand colours (ONE place)
   │  └─ api.ts            API_BASE_URL, API_USES_HTTPS
   ├─ types.ts             shapes of the data exchanged with the backend
   ├─ screens/
   │  ├─ LoginScreen.tsx         log in or create an account
   │  ├─ HomeScreen.tsx          items list: loading / empty / error, pull to refresh, New
   │  ├─ ItemDetailScreen.tsx    create, edit (title, status), delete
   │  ├─ AiPlaygroundScreen.tsx  pick a task, text + optional photo, run, JSON + duration
   │  └─ SettingsScreen.tsx      account, API URL, AI provider/model, theme, logout
   ├─ components/          Screen, AppButton, AppTextField, Card, StateViews (+ Banner)
   ├─ services/
   │  ├─ apiClient.ts      fetch wrapper, auto-refresh on 401 (single in-flight)
   │  ├─ tokenStorage.ts   tokens in expo-secure-store ONLY
   │  ├─ AuthContext.tsx   who is logged in; signIn / signUp / signOut
   │  ├─ auth.ts           login, register, logout, /me
   │  ├─ items.ts          list / create / get / update / delete /items
   │  ├─ ai.ts             runAi(task, input) via an AiBackend (remote today)
   │  └─ imagePicker.ts    pick a photo as compressed base64
   ├─ navigation/
   │  ├─ RootNavigator.tsx auth stack (Login) or tabs: Home | AI | Settings
   │  └─ types.ts          typed route names and params
   └─ theme/
      ├─ tokens.ts         ALL design tokens: colours, spacing, radius, font sizes
      └─ ThemeContext.tsx  useTheme(): colours + light/dark/system preference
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
