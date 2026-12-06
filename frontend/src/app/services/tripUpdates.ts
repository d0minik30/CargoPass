/**
 * app/services/tripUpdates.ts
 *
 * What: what the office changed on the driver's trips between two checks of the list: a UIT
 *       arrived, the truck change was approved or refused, the trip was closed. Each change is one
 *       phone notification (app/services/expiryNotifications.ts shows them). A trip with no UIT
 *       needed gets instead a notice that stays until Delivered (`roadNotices`).
 * Why:  the driver sees the moment the UIT arrives (or the office answers) without watching the
 *       screen. Pure (no Expo) so it runs under `node --test`.
 */
import type { DriverTrip } from "../../types";
import { en, type Strings } from "../i18n/strings.ts";
import { tripState } from "../screens/tripState.ts";

export interface TripUpdate {
  /** Unique per trip and change; also not one of the reminders' ids (they start with "uit-"). */
  id: string;
  tripId: string;
  title: string;
  body: string;
}

/** `previous` null = the first check since the app started: nothing to compare, no notification. */
export function tripUpdates(previous: DriverTrip[] | null, next: DriverTrip[], s: Strings = en): TripUpdate[] {
  if (previous === null) return [];
  const before = new Map(previous.map((t) => [t.id, t]));
  const updates: TripUpdate[] = [];
  for (const trip of next) {
    const old = before.get(trip.id);
    const was = old ? tripState(old) : null;
    const now = tripState(trip);
    const route = `${trip.routeFrom} → ${trip.routeTo}`;
    const add = (kind: string, title: string, body: string) => updates.push({ id: `upd-${trip.id}-${kind}`, tripId: trip.id, title, body });

    if (now === "declared" && was !== "declared" && was !== "expired") add("uit", s.updates.uitTitle, s.updates.uitBody(route, trip.plate));
    else if (now === "closed" && old && was !== "closed") add("closed", s.updates.closedTitle, s.updates.closedBody(route));

    // The office answered TRUCK CHANGED: approved = the trip now has the new plate.
    if (old?.truckChange && !trip.truckChange) {
      if (trip.plate === old.truckChange.plate) add(`truck-${trip.plate}`, s.updates.truckOkTitle, s.updates.truckOkBody(trip.plate));
      else add(`truck-no-${old.truckChange.plate}`, s.updates.truckNoTitle, s.updates.truckNoBody(trip.plate));
    }
  }
  return updates;
}

/**
 * One notice per trip that needs no UIT and is not delivered yet. It stays in the phone's list
 * (a tap or a swipe does not clear it) until Delivered: a UIT trip has its UIT and reminders to
 * bring the driver back, a no-UIT trip only this, so the drop-off is not forgotten.
 */
export function roadNotices(trips: DriverTrip[], s: Strings = en): TripUpdate[] {
  return trips
    .filter((trip) => tripState(trip) === "noUit")
    .map((trip) => ({ id: `road-${trip.id}`, tripId: trip.id, title: s.updates.noUitTitle, body: s.updates.noUitBody(`${trip.routeFrom} → ${trip.routeTo}`) }));
}
