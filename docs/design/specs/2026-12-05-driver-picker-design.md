# Driver picker ("Who's driving?") — short design

Approved by Aron, 2026-12-05.

**Why:** drivers have no login any more (backend step 1b). The driver app needs a first page
where the driver picks their name, then uses the real driver routes instead of mock trips.
Closes Aron's two HANDOFFS items.

**Approaches**
- **A. By device (picked):** Android, and the web presentation's `?pane=driver`, always open
  on the driver picker; the office login stays on the web. No login form ever on the driver
  phone, matches "operator = web, driver = Android".
- B. "I'm a driver" button on the login screen: same everywhere, but one extra tap and the
  email form stays on the driver's phone.

**Design**
- `RootNavigator`: driver mode = `Platform.OS !== "web"` or `?pane=driver`. Driver mode with no
  saved driver → `DriverPicker`; with one → MyTrips → TripDetail. Operator mode unchanged.
  The old `role === "driver"` branch goes.
- `DriverPickerScreen`: "Who's driving?", names from `GET /drivers` as large buttons
  (≥ 48 dp), loading / error + retry / empty states, road-sign look from tokens.
- The picked `{ id, name }` is saved on the device (secure store on Android, sessionStorage per
  pane on web, same as the tokens). Not a secret; driver mode has no auth.
- MyTrips: header "Log out" becomes "Not you?" (forgets the driver, back to the picker).
- `app/services/driver.ts`: `listDrivers()`, `listMyTrips(driverId)` → `GET /drivers/:id/trips`,
  `markDelivered(driverId, tripId)` → `POST /drivers/:id/trips/:tripId/delivered`, all without
  auth. Mock data removed (the backend routes exist).

**Non-goals:** driver login or PIN (known shortcut in GAPS), truck change, CMR upload, push.

**Left to the builder:** exact copy and layout within the road-sign tokens.
