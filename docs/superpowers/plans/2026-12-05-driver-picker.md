# Driver picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The driver app opens on "Who's driving?", the driver picks their name, and My trips uses the real `/drivers/:id/...` routes.

**Architecture:** A pure `isDriverMode(os, search)` decides driver vs operator. A small `DriverContext` holds the picked `{ id, name }` (saved via the same per-pane storage as the tokens). `RootNavigator` shows the picker or the driver stack in driver mode.

**Tech Stack:** Expo / React Native (+ web), React Navigation, expo-secure-store, node --test.

**Spec:** `docs/superpowers/specs/2026-12-05-driver-picker-design.md`

## Global Constraints

- Colours, spacing, fonts only from `frontend/src/theme/tokens.ts`; tap targets ≥ `MIN_TOUCH_SIZE`; max width `DRIVER_MAX_WIDTH`.
- Driver screens must run on web too: no Android-only APIs.
- Driver routes are public: call them with `{ auth: false }`.
- Status always icon + word; English copy.

## Review Focus

- Backend unreachable on the picker → error view with Retry, not a blank screen.
- Saved driver id no longer exists on the server (DB reset) → trips call 404 → "Not you?" still gets the driver back to the picker.
- `GET /drivers` returns `[]` → empty state, not a crash.
- Web `?pane=operator` and `?pane=driver` side by side → each pane keeps its own picked driver (per-pane storage key).
- Corrupt saved JSON → treated as "no driver", picker shows.

---

### Task 1: Driver mode + storage + service

**Files:**
- Modify: `frontend/src/services/pane.ts`, `frontend/src/services/pane.test.ts`
- Modify: `frontend/src/services/tokenStorage.ts` (add `saveDriver`, `getStoredDriver`, `clearDriver`; same per-pane keys)
- Modify: `frontend/src/app/services/driver.ts` (drop mock)

**Interfaces:**
- Produces: `isDriverMode(os: string, search: string): boolean`;
  `saveDriver(d: Driver): Promise<void>`, `getStoredDriver(): Promise<Driver | null>`, `clearDriver(): Promise<void>`;
  `listDrivers(): Promise<Driver[]>`, `listMyTrips(driverId: string): Promise<DriverTrip[]>`, `markDelivered(driverId: string, tripId: string): Promise<void>`.

- [ ] Test in `pane.test.ts`: `isDriverMode("android", "")` true; `isDriverMode("web", "?pane=driver")` true; `isDriverMode("web", "")` false.
- [ ] Run `npm test` → FAIL (not exported). Implement. Run → PASS.
- [ ] Storage + service functions as above; `encodeURIComponent` ids in paths.

### Task 2: DriverContext, picker screen, navigation

**Files:**
- Create: `frontend/src/app/services/DriverContext.tsx` (`DriverProvider`, `useDriver(): { driver: Driver | null | undefined; pick(d): Promise<void>; forget(): Promise<void> }`, `undefined` = still loading)
- Create: `frontend/src/app/screens/DriverPickerScreen.tsx`
- Modify: `frontend/src/navigation/RootNavigator.tsx`, `frontend/src/navigation/types.ts` (`DriverPickerStackParamList`)
- Modify: `MyTripsScreen.tsx` ("Not you?" → `forget`; pass `driver.id`), `TripDetailScreen.tsx` (pass `driver.id`)

- [ ] Build; `npm run typecheck` passes.
- [ ] Run on web `?pane=driver` against the local backend: pick Kovács István → trips load; "Not you?" → picker.

### Task 3: Docs + push

- [ ] PROGRESS (Aron section + table row), HANDOFFS (tick both Aron items), GAPS (tick the "driver picks their name" line).
- [ ] Checks: `backend: npm run typecheck && npm test`, `mobile: npm run typecheck && npm test`; pull --rebase; push main.
