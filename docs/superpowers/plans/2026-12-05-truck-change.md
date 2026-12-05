# Truck Change (operator side) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The operator approves (ANAF `modifVehicul`, same UIT) or refuses the driver's reported truck change from ShipmentDetail.

**Architecture:** Two thin service calls in `web/services/shipments.ts` over Dominik's routes, and one card on ShipmentDetail. No pure logic is added, so there is no new node test; the proof is the type check and a live browser run against the local backend.

**Tech Stack:** Expo SDK 58 (web + Android), React Native, TypeScript strict, tokens from `frontend/src/theme/tokens.ts`.

**Spec:** `docs/superpowers/specs/2026-12-05-truck-change-design.md`

## Global Constraints

- Operator app only; never edit backend files or Aron's (`app/screens/*`, `app/services/driver.ts`, `StatusBadge`, `UitCountdown`, `uitValidity`).
- Tokens only; status = icon + word; targets ≥ `MIN_TOUCH_SIZE`; buttons verb + object; no AI wording.
- Every push: `git pull --rebase origin main`, backend typecheck + test, mobile typecheck + test, each with its own exit code; same push carries `PROGRESS.md`, `HANDOFFS.md` ticks, `GAPS.md` lines. Commits authored by Dávid, no AI trailer.

## Review Focus

1. **Double tap on Approve**: one ANAF message (backend guards it); the buttons are disabled while sending. Checked live.
2. **ANAF down (502) or a 409** (`SAME_PLATE`, `WRONG_STATUS`, `IN_PROGRESS`): the server's message shows, the card stays, Try again works. Checked live with `SAME_PLATE` (driver reports the current plate).
3. **The poll refreshes the screen while sending**: the card must not flicker back or re-enable the buttons mid-send. Checked live.
4. **Note over 200 characters**: blocked by the field's `maxLength`.
5. **Refuse**: nothing goes to ANAF; the card disappears; the Inbox TRUCK card goes away. Checked live.

---

### Task 1: Approve or refuse the truck change

**Files:**
- Modify: `frontend/src/web/services/shipments.ts`, `frontend/src/web/screens/ShipmentDetailScreen.tsx`

**Interfaces:**
- Produces: `approveVehicleChange(id: string, note?: string): Promise<Shipment>` (`POST /shipments/:id/vehicle`, body `{ note }` only when a note is given, the same timeout `submitShipment` uses) and `refuseVehicleChange(id: string): Promise<Shipment>` (`DELETE /shipments/:id/truck-change`).

- [ ] **Step 1: Implement** both service functions.
- [ ] **Step 2: Implement** the "Truck change" card at the top of ShipmentDetail when `shipment.truckChange` is set: warning tone with icon + "Truck change"; text "The driver reports a new truck: <transport.plate> → <truckChange.plate>"; `AppTextField` note (label "Note for ANAF (optional)", `maxLength={200}`, counter); buttons **Approve vehicle change** (primary, loading label "Sending to ANAF…") and **Refuse change** (secondary); both disabled while either call runs; success replaces the shipment with the response; failure shows the server message (`errorMessage`) in a danger `Banner` and keeps the card.
- [ ] **Step 3: Run** `cd frontend && npm run typecheck` → exit 0; `npm test` → PASS; web export → exit 0.
- [ ] **Step 4: Verify live** (local backend): `POST /drivers/d-1/trips/<declared trip>/truck-change { plate: "CJ77NEW" }` → Inbox TRUCK card → Open → card shows old → new → Approve → plate becomes CJ77NEW, card gone, audit line "Truck changed … sent to ANAF"; report again and Refuse → card gone, plate unchanged; report the current plate → Approve → `SAME_PLATE` message, card stays.
- [ ] **Step 5: Commit** `Approve or refuse a truck change on the shipment screen`; same push: `PROGRESS.md` report, tick Dominik's "Truck changed card" handoff, tick the TRUCK gap in `GAPS.md`.
