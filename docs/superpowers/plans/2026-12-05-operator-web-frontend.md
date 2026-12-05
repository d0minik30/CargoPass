# Operator Web Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The operator side of e-Transport Copilot running as an Expo web app (inbox → capture → review → declaration → detail) on mock data, plus the layout-A presentation page showing operator and driver side by side, live.

**Architecture:** Same Expo codebase as Aron's Android driver app. Pure logic (inbox rules, mock store, pane-scoped token keys) lives in small framework-free `.ts` modules with Node tests; screens are thin React Native views over `web/services/shipments.ts`, which runs on a shared `mockStore` until the backend routes land. The presentation page is a static web page with two frames (`?pane=operator`, `?pane=driver`).

**Tech Stack:** Expo SDK 58, React Native + react-native-web, React Navigation 7, TypeScript (strict), Node 24 built-in test runner (`node --test`, type stripping), existing `apiRequest`, `tokens.ts` (look C), Barlow fonts (already loaded in `App.tsx`).

**Spec:** `docs/superpowers/specs/2026-12-05-frontend-design.md` (read it with this plan; product context `docs/PROJECT.md` §2.5-2.7).

## Global Constraints

- Work on `main`. Before every push: `git pull --rebase origin main`, then the checks; push only if all pass (AGENTS.md). Run each check as its own command and read its exit code: never pipe a check through `tail`/`grep` (that hides failures).
- Checks: `cd backend && npm run typecheck && npm test`, then `cd frontend && npm run typecheck && npm test`.
- Commits authored by Dávid, imperative message, **no AI co-author trailer**. Shared files (`frontend/src/types.ts`, `frontend/src/navigation/*`, `frontend/src/theme/tokens.ts`, `frontend/src/config/project.ts`) get small edits and are named in the commit message.
- Colours, spacing, fonts only from `frontend/src/theme/tokens.ts` (look C · Road sign). Status always icon + word. Targets ≥ 48 dp (`MIN_TOUCH_SIZE`). Keyboard focus visible on web.
- **No AI wording anywhere in the UI** (no "AI", "model", provider names). Loading copy: "Reading the documents…". Audit line: "Fields read from the documents".
- No invented numbers in the UI. Buttons are verb + object.
- Driver data never includes prices or supplier details.
- Tested pure modules import other runtime modules **with the `.ts` extension** (`../utils/uitValidity.ts`) so `node --test` can load them; type-only imports stay extensionless. `tsconfig.json` already has `allowImportingTsExtensions`.
- Don't edit Aron's files (`app/screens/*`, `app/services/driver.ts`, `components/StatusBadge.tsx`, `components/UitCountdown.tsx`, `utils/uitValidity.ts`) without his OK; Task 3 says when to ask.

## Review Focus

1. **Both panes logged in at once** (operator left, driver right, same browser tab): each keeps its own session; logging out one leaves the other. Pinned by Task 4's `storageKey` tests.
2. **"Approve all" with a shipment missing plate or driver**: it is not clean, never sent, shows as CHECK/FIX instead. Pinned by Task 2's `isClean` tests.
3. **An already-expired UIT** that was never delivered: the inbox shows it as a decision ("Expired, re-declare"), not as "1 day left", and never as running. Pinned by Task 2.
4. **Rerunning the demo** after a full run: Settings → "Reset demo data" restores the seed in both panes (localStorage is shared). Pinned by Task 1's `resetStore` test.
5. **"Read documents" slow or failing** (backend 120 s timeout later; mock delay now): the Capture screen shows the loading state, then an error with a retry button, never a blank screen. Verified by hand in Task 7 (mock `readDocuments` takes `failOnce` for the check).

---

### Task 1: Test runner, shipment types and the shared mock store

**Files:**
- Modify: `frontend/package.json` (script `"test": "node --test src/**/*.test.ts"`)
- Modify: `frontend/src/types.ts` (shared: add shipment types below; remove nothing yet)
- Create: `frontend/src/services/mockStore.ts`, `frontend/src/web/services/mockSeed.ts`
- Test: `frontend/src/services/mockStore.test.ts`

**Interfaces:**
- Produces (types.ts):
  ```ts
  export type CheckLevel = "ok" | "warning" | "error";
  export interface FieldCheck { field: string; level: CheckLevel; message: string } // field e.g. "transport.plate", "goods.1.ncCode"
  export interface GoodsLine { description: string; ncCode: string | null; quantity: number | null; unit: string | null; netKg: number | null; grossKg: number | null; valueLei: number | null }
  export type DocumentKind = "invoice" | "cmr" | "aviz";
  export interface ShipmentDocument { id: string; kind: DocumentKind; uri: string }
  export interface AuditEntry { at: string; who: string; what: string }
  export interface Driver { id: string; name: string }
  export interface Shipment {
    id: string; status: ShipmentStatus; createdAt: string;
    operationType: 10;
    partner: { name: string | null; country: string | null; taxId: string | null };
    goods: GoodsLine[];
    transport: { plate: string | null; carrierName: string | null; carrierCountry: string | null; date: string | null };
    route: { borderCrossing: number | null; endAddress: string };
    documents: ShipmentDocument[];
    checks: FieldCheck[];
    declarationNeeded: { required: boolean; reason: string } | null;
    driverId: string | null;
    uit: string | null; uitStartDate: string | null; uitValidityDays: number | null;
    confirmation: "full" | "partial" | "rejected" | null;
    truckChange: { plate: string } | null;
    audit: AuditEntry[];
  }
  ```
- Produces (mockStore.ts):
  ```ts
  export interface MockData { version: number; shipments: Shipment[]; drivers: Driver[] }
  export interface KeyValue { get(key: string): string | null; set(key: string, value: string): void }
  export function createStore(kv: KeyValue, seed: () => MockData): { read(): MockData; write(data: MockData): void; reset(): void }
  export const mockStore: ReturnType<typeof createStore>; // web: localStorage; Android/tests: in-memory
  export const MOCK_KEY = "etc.mock.v1";
  ```
- Produces (mockSeed.ts): `export function seedData(now?: Date): MockData` and `export function mockUit(body14: string): string` (14 chars + last two digits of the ASCII sum, as in `app/services/driver.ts`).

- [ ] **Step 1: Write the failing tests** in `mockStore.test.ts` using `node:test` + `node:assert/strict` and an in-memory `KeyValue`:
  - `read returns the seed when storage is empty` → `read().shipments.length === seedData().shipments.length`.
  - `write then read round-trips` → change `shipments[0].status` to `"closed"`, `write`, `read` → `"closed"`.
  - `reset restores the seed after writes` (Review Focus 4).
  - `read reseeds when the stored version differs` → store `{version: 0, ...}`, `read().version === seedData().version`.
  - `mockUit("4K7PQ2XRT9M3LF")` → `"4K7PQ2XRT9M3LF" + two digits`, length 16, matches `/^[0-9ACDEFHJKLMNPQRTUVWXY]{14}[0-9]{2}$/`.
- [ ] **Step 2: Run** `cd frontend && npm test` → FAIL (module not found).
- [ ] **Step 3: Implement** types, `mockSeed.ts`, `mockStore.ts`. Seed (spec §5.5), dates relative to `now`:
  1. `s-demo`: Fliesen Weber GmbH (DE) → BuildCo SRL, `needs_review`, plate `"HU ABC 123"` (error: "No spaces allowed"), goods line 2 `ncCode: null` (error), gross 1240 vs CMR 1180 (warning), `declarationNeeded: {required: true, reason: "1,240 kg > 500 kg · intra-EU acquisition · 15-day UIT"}`, `driverId: null`, border crossing 1.
  2. `s-clean-1..3`: `needs_review`, all checks `ok`, plate + driver set.
  3. `s-expiring`: `declared`, `uitStartDate` = 14 days ago, validity 15, driver set.
  4. `s-road-1..2`: `declared`, recent.
  5. `s-not-needed`: `declarationNeeded: {required: false, reason: "420 kg, 6,200 lei: below both thresholds"}`, status `closed`.
  Drivers: `{id: "d-1", name: "Kovács István"}`, `{id: "d-2", name: "Pop Andrei"}`. Use Romanian/Hungarian company names, not template ones.
  `mockStore` picks `localStorage` when `typeof localStorage !== "undefined"`, else an in-memory map.
- [ ] **Step 4: Run** `npm test` → PASS; `npm run typecheck` → exit 0.
- [ ] **Step 5: Commit** `Add shipment types and shared mock store (shared: types.ts)`; pull --rebase, checks, push.

### Task 2: Inbox rules

**Files:**
- Create: `frontend/src/web/logic/inbox.ts`
- Test: `frontend/src/web/logic/inbox.test.ts`

**Interfaces:**
- Consumes: `Shipment` (Task 1), `uitValidity` from `../utils/uitValidity.ts`.
- Produces:
  ```ts
  export type InboxKind = "fix" | "check" | "clean" | "expiring" | "delivered" | "truck";
  export interface InboxCard { kind: InboxKind; shipmentIds: string[]; title: string; reason: string }
  export function isClean(s: Shipment): boolean;
  export function deriveInbox(shipments: Shipment[], now?: Date): {
    needsYou: InboxCard[];
    running: { onTheRoad: Shipment[]; notNeeded: Shipment[]; closed: Shipment[] };
  };
  ```
  Rules (spec §5.3, with this reading of the status model: approval happens from `needs_review`; *Approve all* approves and sends):
  - `fix`: `needs_review` with ≥ 1 `error` check, or plate/driver missing → one card per shipment, reason = first error messages.
  - `check`: `needs_review`, no errors, ≥ 1 `warning`.
  - `clean`: all shipments where `isClean` (status `needs_review`, every check `ok`, plate and driverId set) → **one** card listing all their ids.
  - `expiring`: `declared` with `daysLeft <= 1`; reason "Expires tomorrow" or, when `expired`, "Expired, re-declare".
  - `delivered`: status `delivered` with `confirmation === null`.
  - `truck`: `truckChange !== null`.
  - Running: `onTheRoad` = `declared` and not expiring; `notNeeded` = `declarationNeeded?.required === false`; `closed` = `closed` and required.
  - Order of `needsYou`: fix, expiring, delivered, truck, check, clean.

- [ ] **Step 1: Write the failing tests** (use `seedData(now)` from Task 1 and small hand-built shipments):
  - `demo shipment is a fix card with both errors in the reason`.
  - `three clean seed shipments make one clean card with three ids`.
  - `clean shipment without a driver is not clean and becomes fix` (Review Focus 2).
  - `UIT 14 days into 15 is expiring with "Expires tomorrow"`.
  - `expired UIT shows "Expired, re-declare" and is not on the road` (Review Focus 3).
  - `delivered with no confirmation is a delivered card`; `confirmed delivery is not`.
  - `not-needed shipment is in running.notNeeded, not in needsYou`.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `inbox.ts` as above.
- [ ] **Step 4: Run** `npm test` → PASS; `npm run typecheck` → exit 0.
- [ ] **Step 5: Commit** `Add inbox rules for the operator`; pull --rebase, checks, push.

### Task 3: Shipments service on the mock store (+ driver hand-off)

**Files:**
- Create: `frontend/src/web/services/shipments.ts`
- Create: `frontend/src/services/useMockSync.ts`
- Modify (with Aron's OK, or ask Aron to do it): `frontend/src/app/services/driver.ts` → read/write trips through `mockStore` via `toDriverTrip`.

**Interfaces:**
- Consumes: `mockStore`, `seedData`, `mockUit` (Task 1), `isClean` (Task 2), `apiRequest`.
- Produces (all `async`, mock behind one `const USE_MOCK = true` with the `shortcut:` comment; real paths per PROJECT.md §2.6):
  `listShipments(): Promise<Shipment[]>`, `getShipment(id): Promise<Shipment>`, `createShipment(): Promise<Shipment>`, `addDocument(id, kind: DocumentKind, uri: string): Promise<Shipment>`, `readDocuments(id, opts?: { failOnce?: boolean }): Promise<Shipment>` (mock: ~1.5 s delay, fills fields from the demo seed's values, appends audit "Fields read from the documents"), `updateShipment(id, patch: Partial<Pick<Shipment,"partner"|"goods"|"transport"|"route"|"driverId">>): Promise<Shipment>` (mock re-runs a tiny local check: plate `/^[0-9A-Z]{2,20}$/`, ncCode 4/6/8 digits, gross ≥ net), `listDrivers(): Promise<Driver[]>`, `approveShipment(id)`, `approveAll(ids: string[])` (skips any id where `!isClean`), `getXml(id): Promise<{ xml: string; valid: boolean; errors: string[] }>` (mock: XML string shaped like `docs/etransport/anaf-reference/examples/aic_01_notificare_v2.xml` from the shipment's fields), `submitShipment(id): Promise<Shipment>` (mock: `submitted` → after ~1 s `declared`, `uit = mockUit(...)`, `uitStartDate` = today, `uitValidityDays = 15`), `confirmDelivery(id, kind: "full"|"partial"|"rejected")` → `closed`, `resetDemo(): void`.
  `toDriverTrip(s: Shipment, drivers: Driver[]): DriverTrip` (no prices, no supplier: `clientName` = "BuildCo SRL" style delivery company, `routeFrom` = border crossing name, `routeTo` = end town).
  `useMockSync(reload: () => void): void`: on web subscribes to `window` `"storage"` events for `MOCK_KEY` and calls `reload`; also polls every 3 s while mounted (works on Android and later against the backend).
- Every write appends an `AuditEntry` (`who`: current user email, or "Driver" for driver actions).

- [ ] **Step 1: Write the failing test** `frontend/src/services/shipmentsCore.test.ts` for the pure part, extracted to `frontend/src/services/shipmentsCore.ts`: `applyLocalChecks(s: Shipment): FieldCheck[]` (plate with spaces → error "No spaces allowed"; ncCode `"3214 10 10"` normalised to `"32141010"` → ok; gross < net → error) and `toDriverTrip` (result has no key containing "value" or "partner").
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `shipmentsCore.ts`, then `shipments.ts` and `useMockSync.ts` on top.
- [ ] **Step 4: Ask Aron** to point `app/services/driver.ts` at `mockStore` (`listMyTrips` = shipments with `driverId` = current driver mapped by `toDriverTrip`; `markDelivered` sets status `delivered`); do it yourself only with his OK. Until then the driver pane shows his old mock.
- [ ] **Step 5: Run** `npm test` and `npm run typecheck` → both exit 0.
- [ ] **Step 6: Commit** `Add shipments service on the shared mock store`; pull --rebase, checks, push.

### Task 4: Web build and pane-scoped login storage

**Files:**
- Modify: `frontend/package.json` / lockfile via `npx expo install react-dom react-native-web @expo/metro-runtime`
- Create: `frontend/src/services/pane.ts`
- Modify: `frontend/src/services/tokenStorage.ts`
- Test: `frontend/src/services/pane.test.ts`

**Interfaces:**
- Produces: `export type Pane = "operator" | "driver"`, `export function paneFromSearch(search: string): Pane` (`?pane=driver` → `"driver"`, anything else → `"operator"`), `export function storageKey(pane: Pane, name: string): string` (`"operator.accessToken"` style, prefixed with `PROJECT.slug` the way `tokenStorage.ts` does).
- `tokenStorage.ts`: same exports as today. `Platform.OS === "web"` → `sessionStorage` with `storageKey(paneFromSearch(location.search), …)`; else `expo-secure-store` unchanged. Comment: `shortcut: sessionStorage is not encrypted; fine on the demo laptop, revisit before any real deployment`.

- [ ] **Step 1: Write the failing tests:** `paneFromSearch("?pane=driver") === "driver"`, `paneFromSearch("") === "operator"`, `paneFromSearch("?pane=evil") === "operator"`, `storageKey("operator","accessToken") !== storageKey("driver","accessToken")` (Review Focus 1).
- [ ] **Step 2: Run** `npm test` → FAIL. **Step 3: Implement** `pane.ts` and the web branch. **Step 4:** `npm test`, `npm run typecheck` → exit 0.
- [ ] **Step 5: Verify by hand:** `npm run web` → login screen loads in the browser; log in with the seeded user; reload keeps the session; open `?pane=driver` in the same tab context and log in with the driver account → both sessions coexist. (Driver login needs the backend `driver` role and seeded driver from the spec §5.8.1; if it's not there yet, note it and continue.)
- [ ] **Step 6: Commit** `Run the app on the web with one login per pane`; pull --rebase, checks (incl. `npx expo start --android` still bundles), push.

### Task 5: Operator navigation skeleton

**Files:**
- Modify: `frontend/src/navigation/types.ts`, `frontend/src/navigation/RootNavigator.tsx` (shared)
- Create: `frontend/src/web/screens/{InboxScreen,CaptureScreen,ReviewScreen,DeclarationScreen,ShipmentDetailScreen}.tsx` (each a titled placeholder in this task)
- Modify: `frontend/src/screens/SettingsScreen.tsx` (link to AI Playground, "Reset demo data" button → `resetDemo()`)
- Delete: `HomeScreen.tsx`, `ItemDetailScreen.tsx`, `services/items.ts` and their types (`Item`, `NewItemInput`, `ItemChanges`) once nothing imports them.

**Interfaces:**
- Produces `OperatorStackParamList = { Inbox: undefined; Capture: { shipmentId: string }; Review: { shipmentId: string }; Declaration: { shipmentId: string }; ShipmentDetail: { shipmentId: string } }`; tabs become `Shipments` (operator stack) | `Settings`; the `Ai` tab is removed and `AiPlayground` is pushed from Settings. Driver routing unchanged.

- [ ] **Step 1:** Implement the param list, stack, tabs, placeholders, Settings changes; delete the item files.
- [ ] **Step 2: Run** `npm run typecheck` → exit 0; `npm test` → PASS.
- [ ] **Step 3: Verify by hand** on web: login → Inbox placeholder; Settings → AI Playground opens; Reset demo data runs.
- [ ] **Step 4: Commit** `Replace the items template with the operator stack (shared: navigation)`; pull --rebase, checks, push.

### Task 6: Inbox screen

**Files:** `frontend/src/web/screens/InboxScreen.tsx`
**Consumes:** `listShipments`, `approveAll`, `useMockSync`, `deriveInbox`, `StatusBadge`, `UitCountdown`.

- [ ] **Step 1: Implement:** header with tabs **NEEDS YOU n** / **RUNNING n** (Barlow Condensed, yellow active tab); needs-you cards per spec §5.3 (tag with icon + word in the kind's colour, "who → whom" line, reason line, one button: Review → `Review`, Approve all → `approveAll(ids)`, Decide/Confirm → `ShipmentDetail`); Running lists with `UitCountdown` on on-the-road rows; **New shipment** → `createShipment()` → `Capture`. Content max width 1280; refresh via `useMockSync`.
- [ ] **Step 2: Run** `npm run typecheck` → exit 0.
- [ ] **Step 3: Verify by hand** on web against the seed: FIX card for Fliesen Weber, CLEAN card "3 shipments", 1-DAY card; Approve all moves the three to Running with UITs.
- [ ] **Step 4: Commit** `Add the operator inbox`; pull --rebase, checks, push.

### Task 7: Capture screen

**Files:** `frontend/src/web/screens/CaptureScreen.tsx`; demo placeholder images `frontend/assets/demo/invoice-fliesen-weber.png`, `cmr-fliesen-weber.png` (rendered placeholders matching the seed; swapped for the team's real ones later).
**Consumes:** `pickImageBase64` (existing), `addDocument`, `readDocuments`.

- [ ] **Step 1: Implement:** two slots (Factură, CMR; Aviz optional) each filled from the picker or "Use demo document"; **Read documents** disabled until one document exists; loading state "Reading the documents…"; on error: message + **Try again** (Review Focus 5); success → `Review`.
- [ ] **Step 2: Run** `npm run typecheck` → exit 0.
- [ ] **Step 3: Verify by hand:** happy path; then call with `failOnce: true` (temporary toggle) → error + Try again works; remove the toggle.
- [ ] **Step 4: Commit** `Add the capture screen`; pull --rebase, checks, push.

### Task 8: Review screen and its components

**Files:**
- Create: `frontend/src/components/{FieldRow,GoodsLineCard,CheckSummary,DocumentViewer}.tsx`
- Modify: `frontend/src/web/screens/ReviewScreen.tsx`
**Consumes:** `getShipment`, `updateShipment`, `listDrivers`, `approveShipment`, `FieldCheck`.
**Produces:** `FieldRow({ label: string; roLabel?: string; value: string; check?: FieldCheck; onChange?: (v: string) => void })`, `GoodsLineCard({ line: GoodsLine; index: number; checks: FieldCheck[]; onChange })`, `CheckSummary({ shipment: Shipment })`, `DocumentViewer({ documents: ShipmentDocument[] })`.

- [ ] **Step 1: Implement** per spec §5.2: ≥ 1024 px → `DocumentViewer` left, fields right; below → one column (no horizontal scroll); `CheckSummary` on top; "Needs your attention" lists every non-ok check first; groups Operation (fixed "10 · Intra-EU acquisition"), Partner, Goods, Transport (**plate field + driver picker from `listDrivers`**), Route (border crossing picker 1-38 names from the XSD annotations for the ones the seed uses, end address), Documents. Labels English + RO term (glossary in PROJECT.md §8). **Approve** disabled while any `error` or missing plate/driver; on press → `approveShipment` → `Declaration`.
- [ ] **Step 2: Run** `npm run typecheck` → exit 0.
- [ ] **Step 3: Verify by hand** with `s-demo`: fix plate to `ABC123`, enter NC `3214 10 10`, pick Kovács István → errors gone, warning stays, Approve enabled; narrow the window under 1024 px → single column.
- [ ] **Step 4: Commit** `Add the review screen`; pull --rebase, checks, push.

### Task 9: Declaration and shipment detail

**Files:** `frontend/src/web/screens/DeclarationScreen.tsx`, `ShipmentDetailScreen.tsx`
**Consumes:** `getXml`, `submitShipment`, `confirmDelivery`, `useMockSync`, `StatusBadge`, `UitCountdown`.

- [ ] **Step 1: Implement Declaration:** read-only XML (monospace from tokens), "Valid against ANAF schema v2" or the error list, **Send to ANAF** labelled "simulated ANAF", status *in processing → ok*, then → `ShipmentDetail`.
- [ ] **Step 2: Implement ShipmentDetail:** `StatusBadge`, UIT (Barlow Condensed) + `UitCountdown`, driver + plate, **Confirm delivery** (full / partial / rejected; enabled when status `delivered`), timeline from status history, audit log (newest first). Truck change is SHOULD: skip unless time remains.
- [ ] **Step 3: Run** `npm run typecheck` → exit 0.
- [ ] **Step 4: Verify by hand:** full path from Review → Send → UIT shown with "15 days left".
- [ ] **Step 5: Commit** `Add declaration and shipment detail screens`; pull --rebase, checks, push.

### Task 10: Presentation page (layout A) and end-to-end check

**Files:** `frontend/public/presentation.html` (static page served by the Expo web dev server; if Expo doesn't serve `public/` in this setup, use a web-only screen instead and note it).

- [ ] **Step 1: Implement:** one page, look C colours, two labelled panes: OFFICE · OPERATOR (`<iframe src="/?pane=operator">`, ~70 %, full height) and ROAD · DRIVER (`<iframe src="/?pane=driver">` at 390 × 800 inside a phone frame, scaled to fit, ~30 %). Nothing else on the page.
- [ ] **Step 2: Verify by hand** (spec §7 "Done means"): open `/presentation.html`; log in left as operator, right as driver (Kovács István); run PROJECT.md §2.3 on mock data; the driver pane switches from *Waiting for the office* to the UIT + QR within 3 s of *Send to ANAF*; driver taps DELIVERED → operator inbox shows the DELIVERED card → Confirm → both sides closed. Settings → Reset demo data → both panes back to the seed. (Needs Task 3 Step 4 done by Aron and the backend driver login.)
- [ ] **Step 3: Run** all checks; Android still bundles (`npx expo start --android`, open on a phone or emulator: driver screens unchanged).
- [ ] **Step 4: Commit** `Add the side-by-side presentation page`; pull --rebase, checks, push.
