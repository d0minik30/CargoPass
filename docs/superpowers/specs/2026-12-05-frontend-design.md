# Frontend design: operator web app + presentation view

Status: **draft for Dávid's approval** (2026-12-05). Owner: Dávid. Scope: the operator side
(web) and the side-by-side presentation view. The driver screens are Aron's (Android) and are
described only where they meet this work. Product context: `docs/PROJECT.md` (§2.7 holds the
agreed frontend decisions; this doc turns them into a buildable design).

## 1. Intent

The demo must show, live, that a shipment goes from a foreign invoice to a UIT on the driver's
phone with the operator touching it only where a human decision is needed. The operator side is
where the judges see the "work removed"; the presentation view is where they see the hand-off
to the driver happen in the same second.

## 2. Goals, non-goals, anti-goals

**Goals**
- The operator follows the 9-step workflow (PROJECT.md §2.7 / the step table from the
  brainstorm) and only acts at decisions: fix fields, pick plate + driver, approve, send,
  confirm delivery.
- A wide, readable Review screen: document on the left, fields on the right, problems first.
- One projected web page showing operator (left, ~70%) and driver (right, ~30%, phone frame)
  live, each with its own login.
- Look "C · Road sign" everywhere, from `tokens.ts` only.

**Non-goals (this doc)**
- Backend routes, the AI task, the ANAF simulator, the database: other teammates. Until they
  land, the frontend runs on mock data.
- The driver screens themselves (Aron).
- Real ANAF filing, multi-client accounts, notifications (PROJECT.md WON'T / SHOULD lists).

**Anti-goals (a failure even if it works)**
- It looks like a generic AI dashboard: stat strips, gradients, violet, glass, invented numbers.
- The UI mentions AI or a model anywhere (team decision: the model stays invisible).
- The operator has to read clean shipments one by one instead of approving them in one go.
- The demo depends on venue Wi-Fi or on the phone to show the hand-off: the projected page
  must work from the laptop alone.

## 3. Constraints (found in the code)

- One Expo SDK 58 codebase (`frontend/`), React Navigation, `apiRequest` client, `runAi` only in
  `services/ai.ts`. Web build is not set up yet: `react-dom` and `react-native-web` are not
  installed.
- Login tokens use `expo-secure-store` (`services/tokenStorage.ts`), which has **no web
  support**. The web build needs another store.
- Fonts: Barlow / Barlow Condensed via `@expo-google-fonts` + `expo-font` (Aron, already on
  main; works on web).
- Shared files (AGENTS.md): `types.ts`, `navigation/*`, `tokens.ts`, `config/project.ts`.
  Small edits, named in the commit message.
- Mobile has no test runner; the check is `npm run typecheck` (AGENTS.md).

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | **Expo web from the same codebase**; presentation view = one web page with two frames (operator full width left, driver in a ~390 px phone frame right) | One codebase, real screens on both sides, Aron's driver screens reused. Costs: web dependencies, a web token store, desktop layouts in React Native, driver screens must stay web-safe. |
| 2 | Separate operator web app (React + Vite) | Free desktop UI, but types, API client and auth twice in 24 h; the driver pane still needs Expo web or approach 3. |
| 3 | Operator web + mirror Aron's real phone next to it (scrcpy) | Literally the real phone, but two windows, a cable/Wi-Fi link that can drop, lag. **Kept as the backup** if the driver screens fail on the web. |

Chosen: **1**, the smallest amount of new work for a fully real demo. PROJECT.md §2.7 and
Aron's plan already assume it.

## 5. The design

### 5.1 Web setup (Dávid)
- Add the Expo web dependencies (`react-dom`, `react-native-web`, and whatever
  `npx expo install` asks for). Run with `npm run web`.
- **Web token store:** on web, `tokenStorage.ts` uses `sessionStorage`, with keys prefixed by
  the **pane** (`operator` / `driver`). The pane comes from the URL (`?pane=driver`, default
  `operator`). Android keeps `expo-secure-store` unchanged. Same exported functions, so no
  caller changes. Mark it `shortcut: sessionStorage is not encrypted; fine on the demo laptop,
  revisit before any real deployment`.
- Role routing stays role-based on every platform: role `driver` → Aron's driver stack;
  otherwise the operator stack.

### 5.2 Operator screens (web, wide layout)

Layout rule: content max width ~1280 px; at ≥ 1024 px wide, two-column layouts
(`useWindowDimensions`); below that, one column (still usable on a phone, not optimised).

| Screen | What it shows | Workflow steps |
|---|---|---|
| **Inbox** (home) | Header: product name, tabs **NEEDS YOU n** / **RUNNING n**. "Needs you": one card per decision (see 5.3). "Running": calm list grouped as *on the road* (with `UitCountdown`) and *delivered, awaiting close*, plus "No UIT needed" shipments with the reason. Button **New shipment**. | entry, 4, 8, 9 |
| **Capture** | Add the invoice (photo/file) and the CMR (photo), each tagged Factură / CMR / Aviz; **Read documents** → loading "Reading the documents…" (no AI wording) → Review. | 1, 2 |
| **Review** ★ | Left: `DocumentViewer` (zoomable document, switch invoice/CMR). Right: `CheckSummary` (UIT required + reason, error/warning counts) → "Needs your attention" first (`FieldRow`s) → groups Operation, Partner, Goods (`GoodsLineCard`), Transport, Route, Documents. **Transport group: pick plate + driver here** (the plate is in the XML). Labels: English + Romanian SPV term. **Approve** disabled while errors exist. | 3, 4, 5 |
| **Declaration** | Read-only XML, "Valid against ANAF schema v2" or the error list, **Send to ANAF** (labelled *simulated ANAF*), status *in processing → ok*, UIT issued → ShipmentDetail. | 6, 7 |
| **ShipmentDetail** | `StatusBadge`, UIT + `UitCountdown`, assigned driver + plate, actions (Confirm delivery: full / partial / rejected; Change vehicle = SHOULD), timeline, audit log ("Fields read from the documents", edits, approval, sent, delivered). | 7, 8, 9 |
| **Settings** | Existing screen; AI Playground stays reachable from here as a team debug tool, never shown in the demo. | — |

### 5.3 Inbox cards (derived from shipment status)

| Card | When | Action |
|---|---|---|
| **FIX n** (red) | `needs_review` with errors | Review |
| **CHECK** (black/yellow) | warnings only, not yet approved | Review |
| **CLEAN n** (green) | `ready`, no errors or warnings | **Approve all** (approves + sends them) |
| **1 DAY** (red) | `declared`, UIT expires within 1 day, not delivered | Decide: confirm or re-declare (opens ShipmentDetail) |
| **DELIVERED** (green) | driver tapped Delivered | Confirm full / partial / rejected |
| **TRUCK** (black/yellow) | driver reported a truck change (SHOULD) | Approve vehicle change |

Each card: tag (icon + word), one line of who → whom, one line of why, one button.

### 5.4 Presentation view (layout A)
- A single web page (e.g. `presentation.html` served with the web build, or a web-only screen)
  with two frames: left = the app with `?pane=operator`, full height, ~70%; right = the app with
  `?pane=driver` inside a phone frame (~390 × 800, scaled to fit), ~30%. Each frame logs in
  separately (5.1). Labels above the panes: OFFICE · OPERATOR / ROAD · DRIVER. Nothing else on
  the page.
- **Live update between the panes:** with the real backend, the driver screen refreshes on a
  short interval (every 2-3 s) or on focus. **In mock mode** the two frames are separate
  JavaScript worlds, so the mock store lives in `localStorage` (shared by same-origin frames) and
  each pane re-reads it on the browser's `storage` event. Aron's real phone only follows when the
  real backend is up.

### 5.5 Mock data (until the backend lands)
- `web/services/shipments.ts` with one `USE_MOCK` flag; same function names as the §2.6 contract.
- Seed: (1) the demo shipment Fliesen Weber GmbH → BuildCo SRL with the planted flaws (plate
  "HU ABC 123", NC code missing on line 2, CMR/invoice weight differs); (2) three clean
  shipments for *Approve all*; (3) one declared shipment 14 days into a 15-day UIT for the
  1-DAY card; (4) a few *on the road* for the Running view.
- "Read documents" in mock mode returns the seeded fields after a short delay.

### 5.6 Look and copy
- Look C tokens only; Barlow body, Barlow Condensed for tags, buttons, codes (UIT, plates, NC).
- Copy: plain words, verb + object on buttons (*Read documents*, *Approve all*, *Send to ANAF*),
  no AI wording, no invented numbers; Romanian terms beside the English labels where the operator
  knows them from SPV.
- Accessibility: status = icon + word, tap/click targets ≥ 48 dp, keyboard focus visible on web.

### 5.7 Shared with Aron
- Aron builds `UitCountdown({ startDate, validityDays })`, `StatusBadge({ status })`, `UitQr`.
- Dávid builds `FieldRow`, `GoodsLineCard`, `CheckSummary`, `DocumentViewer`, the web token
  store and the presentation page.
- Statuses: PROJECT.md §2.5 (`draft → needs_review → ready → submitted → declared → delivered →
  closed`, `expired` derived).

### 5.8 Calls made after the builder review (Dávid can overrule)
1. **Login is real, shipments are mocked.** The template backend (auth only) runs on the demo
   laptop; each pane logs in with a real account. Needed from the backend person: role `driver`
   in `schema.ts` + auth, and one seeded driver account. Until then the driver pane can't log in;
   this is the one backend dependency of this doc.
2. **One shared mock store, written by Dávid:** `services/mockStore.ts` (localStorage on web,
   in-memory on Android) with the seed data. Both `shipments.ts` (Dávid) and `driver.ts` (Aron)
   read and write through it, so the hand-off works across the two panes. Tell Aron.
3. **The frontend defines the shipment types now** in `frontend/src/types.ts` from PROJECT.md §2.5:
   `Shipment` (status, fields grouped as in Review, goods lines, plate, driverId, uit,
   uitStartDate, validityDays), `FieldCheck` (`field`, `level: "ok" | "warning" | "error"`,
   `message`), `AuditEntry`, `DriverTrip` (no prices or supplier details). Shared with the
   backend person as the proposed response shape; adjust when the routes land.
4. **Drivers come from `GET /drivers`** (driver users of the company); in mock mode two seeded
   drivers. Request this route with the role change.
5. **"Clean" includes the assignment:** a shipment is CLEAN only when every field passes AND
   plate + driver are set. The three clean seed shipments come with both. *Approve all* never
   sends a shipment without a plate.
6. **Scope order for the frontend:** confirm delivery is **MUST** (demo step 5 needs it);
   truck change is last (SHOULD) and the first thing dropped.
7. **Demo documents:** placeholder images (a rendered German invoice and CMR matching the seed)
   until the team's real ones exist; swapping them is one step at the end.

## 6. Left to the builder
- Exact file names and component props beyond those above.
- Whether the presentation page is a static HTML file or a web-only screen (whichever Expo web
  serves most simply).
- The phone-frame drawing and exact pane proportions.
- The polling interval and `storage`-event wiring details.
- Desktop breakpoints and spacing (from tokens).

## 7. Done means
- `npm run web` opens the operator Inbox; the full demo path (PROJECT.md §2.3) works on mock data.
- The presentation page shows both panes, each logged in as its own role, and the driver pane
  switches to the UIT within a few seconds of *Send to ANAF*.
- `npm run typecheck` passes; the Android build still starts (driver side unaffected).
