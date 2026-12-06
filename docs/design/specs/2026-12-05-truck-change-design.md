# Truck change: operator side (short design)

Date: 2026-12-05 · Owner: Dávid (operator web) · Approved by Dávid in conversation

## Why

After departure the truck plate is the only field that may change on a declared transport;
driving on with a plate ANAF does not know is a 20,000-100,000 lei fine. The driver reports a new
truck from the phone (Aron, `POST /drivers/:driverId/trips/:tripId/truck-change`); the backend can
send ANAF's `modifVehicul` for the same UIT (Dominik, `POST /shipments/:id/vehicle`) or drop the
request (`DELETE /shipments/:id/truck-change`). Today the Inbox TRUCK card opens ShipmentDetail,
which has no way to decide: a dead end (`GAPS.md`).

## Goals / non-goals

- Goal: the operator approves or refuses the driver's new truck from ShipmentDetail; approval
  reaches ANAF and the plate changes, same UIT.
- Non-goal: the operator typing a different plate (the backend allows `{ plate }`; nobody asked).
- Non-goal: a confirmation dialog before Refuse (nothing goes to ANAF; the driver can report again).
- Anti-goal: sending to ANAF from the Inbox with one tap and no context.

## Approaches

One sensible way: the TRUCK card keeps opening ShipmentDetail, where the decision is made.
Approving straight from the Inbox was dropped (one tap sends an ANAF message with no context).

## Design

1. `web/services/shipments.ts`: `approveVehicleChange(id: string, note?: string): Promise<Shipment>`
   → `POST /shipments/:id/vehicle` (`{ note }` only when given; same long timeout as submit, the
   backend waits ~2 s for ANAF); `refuseVehicleChange(id: string): Promise<Shipment>` →
   `DELETE /shipments/:id/truck-change`.
2. ShipmentDetail: when `truckChange` is set, a "Truck change" card at the top (warning tone,
   icon + word): "The driver reports a new truck: <old plate> → <new plate>", an optional note
   for ANAF (max 200 characters, counter), buttons **Approve vehicle change** (primary; while
   sending, "Sending to ANAF…") and **Refuse change** (secondary). Both disabled while either runs.
   On success the screen shows the returned shipment (new plate, card gone, audit line). On error:
   the server's message in a banner, the card stays, the operator can try again.
3. Nothing else changes: the Inbox TRUCK card and its routing stay as they are.

## Left to the builder

Exact copy within the rules (verb + object, no AI wording); layout inside the card.
