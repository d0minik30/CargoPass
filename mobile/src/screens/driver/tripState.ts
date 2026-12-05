/**
 * screens/driver/tripState.ts
 *
 * What: the one state a driver's trip is in, from its status and UIT.
 * Why:  the list and the detail screen must agree on it.
 */
import type { DriverTrip } from "../../types";
import { uitValidity } from "../../utils/uitValidity";

export type TripState = "papers" | "waiting" | "declared" | "expired" | "delivered" | "closed";

export function tripState(trip: DriverTrip): TripState {
  if (trip.status === "closed") return "closed";
  if (trip.status === "delivered") return "delivered";
  if (trip.status === "declared" && trip.uit && trip.uitStartDate && trip.uitValidityDays) {
    return uitValidity(trip.uitStartDate, trip.uitValidityDays).expired ? "expired" : "declared";
  }
  // The office's own drafts never reach the driver, so a draft here is papers this driver sent.
  if (trip.status === "draft" || trip.status === "needs_review") return "papers";
  return "waiting";
}

/** "Petea → Cluj-Napoca"; papers show no route while the office is still reading and fixing it. */
export function tripTitle(trip: DriverTrip): string {
  return tripState(trip) === "papers" || !trip.routeTo ? "Papers for the office" : `${trip.routeFrom} → ${trip.routeTo}`;
}

/** Same as the backend's plate rule: capitals and digits, no spaces or dashes. */
export const normalisePlate = (value: string) => value.toUpperCase().replace(/[\s-]/g, "");
export const isPlate = (value: string) => /^[0-9A-Z]{2,20}$/.test(normalisePlate(value));

/** Active trips first: what the driver needs on the road now. */
export const TRIP_ORDER: Record<TripState, number> = { declared: 0, expired: 1, papers: 2, waiting: 2, delivered: 3, closed: 4 };
