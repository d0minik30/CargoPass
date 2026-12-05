# Inbox columns and adding drivers (operator web), 2026-12-05

Approved by Aron for Dávid. Operator web only (`frontend/src/web` + the shared Settings screen).

## 1. Add drivers
The backend starts with no drivers (`dc95833`), so nothing can be assigned or approved until the
office adds one: `POST /drivers { name }` (2–80 chars; 400 bad name, 401 no login).

- `createDriver(name)` in `web/services/shipments.ts`, next to `listDrivers`.
- `web/components/AddDriverForm.tsx`: name field + "Add driver" (+ Cancel when inline), the length
  rule checked before sending, the server's error under the field. One component, two places:
  - **Settings**: a "Drivers" card lists the drivers and always shows the form; after a save the list reloads.
  - **Review**: an "Add driver" link under the driver picker opens the form inline; a save reloads
    `drivers` and picks the new driver through the same save as the picker.
- With an empty list the picker hint says "No drivers yet: add one." (it said "Loading drivers…" forever).

## 2. Inbox "Needs you" as 4 columns
- Pure logic in `web/logic/inbox.ts`: every card gets `at` = the shipment's last change (newest
  `audit[].at`, else `createdAt`; the "clean" card takes the newest of its shipments).
  `inboxColumns(cards)` groups them: Papers (`papers`) | To fix (`fix`, `check`) | On the road
  (`truck`, `delivered`, `expiring`) | Ready to send (`clean`), newest first inside a column.
  `timeTag(at, now, lang)`: "18:23" today, "4 dec., 18:23" other days (both languages).
- Screen: four columns side by side with a header and a count; each card keeps its kind tag and adds
  the time tag; an empty column says "Nothing here". Below ~1000 px the columns stack.
  The "Running" tab stays as it is.

## 3. Papers card
Title "Kovács István · CJ55NEW" (driver · plate, whichever is known), reason "3 photos" (or
"Waiting for the photos"), plus the time tag. Company and date are not known before Read documents,
so the card does not show them.

## Not in this change
Backend and the driver app. The driver's "unreadable photo" message is asked of Aron (driver app)
and Dominik/Roby (the `PHOTO_UNREADABLE` check) in `HANDOFFS.md`.
