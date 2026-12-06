# Driver sends the papers: operator side (short design)

Date: 2026-12-05 · Owner: Dávid (operator web) · Needs: Dominik (route), Aron (phone screen)

## Why

In a real intra-EU purchase the Romanian buyer must declare and hold the UIT before the goods
cross into Romania, and needs the truck plate from its partner. The final facts (invoice, CMR
weight, plate) only exist at loading, in the truck. Today drivers photograph the papers and send
them to the office over chat; the office retypes them into SPV and messages the UIT back. We
replace that chat loop: **papers out from the driver's phone → the office reads, checks and
declares → the UIT back to the same phone.**

## Goals / non-goals / anti-goals

- Goal: the driver's photos start a shipment the office can turn into a UIT without retyping.
- Goal: the demo story "photo at loading → UIT on the phone before Petea" works end to end.
- Non-goal: matching driver photos to a shipment the office already created (attach-to-trip
  already exists: `POST /drivers/:driverId/trips/:tripId/documents`).
- Non-goal: the driver typing anything beyond what the phone already knows (driver, plate).
- ~~Anti-goal: reading photos with no operator in the loop.~~ Changed 12-06 (Dominik): the server reads
  the papers once the phone sends them all (`shipments/autoRead.ts`); the operator steps in only on
  errors / warnings or a failed reading, and gives the final okay (Approve all) before ANAF.
- Anti-goal: the driver ever seeing prices or the supplier.

## Approaches (picked: A)

- **A. Reuse Capture (picked).** Driver photos create a draft with driver + plate; a new Inbox
  card opens the existing Capture screen with the photos in place; the operator may add an
  emailed invoice, taps Read documents, then Review as today. Least new code; reading stays
  operator-triggered (team agreement in `docs/BACKEND.md`).
- B. Read automatically on arrival: fewer taps, but the AI runs unattended on every photo, against
  the team's agreement, and more backend work.
- C. A separate "From drivers" tab: splits the operator's attention; the Inbox is the one place
  for decisions.

## Design (operator web)

1. **Inbox card `papers`** (in `web/logic/inbox.ts`): a `draft` shipment with a `driverId` and at
   least one document with `byDriver: true` → card "New papers from <driver name> · <plate>",
   reason "<n> photos from the road", button "Open papers" → `Capture`. Ordered first in Needs
   you (a truck may be waiting at loading). Test in `inbox.test.ts`.
2. **Capture** shows the driver's photos in their slots with a "From the driver" note; the operator
   can add or replace any slot (e.g. the invoice that came by email); Read documents as today.
   The driver and plate are already set, so Review only needs the rest.
3. **Review / ShipmentDetail**: documents with `byDriver: true` carry a "From the driver" label in
   the document viewer and on ShipmentDetail (also closes Dominik's handoff).
4. No other screen changes; the UIT reaches the phone as it does now.

## Needs from others (to add to `HANDOFFS.md`)

- **Dominik:** `POST /drivers/:driverId/shipments` `{ plate }` → creates a `draft` with that driver
  and plate (no login, like the other driver routes) and returns its `DriverTrip`; the existing
  driver photo route accepts a draft and `kind: "invoice"` too; `/extract` keeps the plate the
  driver sent unless the CMR shows another (then the existing plate warning). Your call on the
  details.
- **Aron:** "Send papers" on My trips: plate (prefilled from the last trip), photos tagged CMR /
  Factură / Aviz, then the draft shows "Papers sent, waiting for the office" until the UIT arrives.

## Left to the builder

Copy wording within the rules (verb + object, no AI wording), how the driver's name reaches the
card (drivers list already loaded by `listDrivers()`), test details.
