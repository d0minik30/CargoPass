/**
 * app/screens/tripState.ts
 *
 * What: the one state a driver's trip is in, from its status, UIT and whether it needs one.
 * Why:  the list and the detail screen must agree on it.
 */
import type { DriverTrip } from "../../types";
import { uitValidity } from "../../utils/uitValidity.ts";
import type { Strings } from "../i18n/strings.ts";

export type TripState = "papers" | "waiting" | "noUit" | "declared" | "expired" | "delivered" | "closed";

export function tripState(trip: DriverTrip): TripState {
  if (trip.status === "closed") return "closed";
  if (trip.status === "delivered") return "delivered";
  if (trip.status === "declared" && trip.uit && trip.uitStartDate && trip.uitValidityDays) {
    return uitValidity(trip.uitStartDate, trip.uitValidityDays).expired ? "expired" : "declared";
  }
  // The office's own drafts never reach the driver, so a draft here is papers this driver sent.
  if (trip.status === "draft" || trip.status === "needs_review") return "papers";
  // Approved and under both thresholds: drive now, no UIT. null (not worked out yet) keeps waiting.
  if (trip.status === "ready" && trip.declarationNeeded?.required === false) return "noUit";
  return "waiting";
}

/**
 * Can the driver tap Delivered? Only on a drivable trip (UIT or no UIT needed), and not while a
 * TRUCK CHANGED waits for the office: ANAF must hear about the new truck before the trip ends.
 */
export function canDeliver(trip: DriverTrip): boolean {
  const state = tripState(trip);
  return (state === "declared" || state === "noUit") && !trip.truckChange;
}

/**
 * On the road: a UIT (even an expired one) or no UIT needed, not delivered yet. Same rule as the
 * server's: new papers (Send papers) only once this trip is delivered, one load at a time.
 */
export function onTheRoad(trip: DriverTrip): boolean {
  const state = tripState(trip);
  return state === "declared" || state === "expired" || state === "noUit";
}

/** "Petea → Cluj-Napoca"; papers show no route while the office is still reading and fixing it. */
export function tripTitle(trip: DriverTrip, papersTitle: string): string {
  return tripState(trip) === "papers" || !trip.routeTo ? papersTitle : `${trip.routeFrom} → ${trip.routeTo}`;
}

/** Why no UIT is needed, in the driver's language (the server's reason is the office's English). */
export function noUitReason(trip: DriverTrip, s: Strings): string {
  const kg = trip.declarationNeeded?.grossKg;
  return kg === undefined ? s.trip.noUitFallback : s.trip.noUitReason(kg.toLocaleString(s.locale));
}

/** Same as the backend's plate rule: capitals and digits, no spaces or dashes. */
export const normalisePlate = (value: string) => value.toUpperCase().replace(/[\s-]/g, "");
export const isPlate = (value: string) => /^[0-9A-Z]{2,20}$/.test(normalisePlate(value));

/** Active trips first: what the driver needs on the road now. */
export const TRIP_ORDER: Record<TripState, number> = { declared: 0, noUit: 0, expired: 1, papers: 2, waiting: 2, delivered: 3, closed: 4 };
