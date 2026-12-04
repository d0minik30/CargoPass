/**
 * screens/driver/tripState.ts
 *
 * What: the one state a driver's trip is in, from its status and UIT.
 * Why:  the list and the detail screen must agree on it.
 */
import type { DriverTrip } from "../../types";
import { uitValidity } from "../../utils/uitValidity";

export type TripState = "waiting" | "declared" | "expired" | "delivered" | "closed";

export function tripState(trip: DriverTrip): TripState {
  if (trip.status === "closed") return "closed";
  if (trip.status === "delivered") return "delivered";
  if (trip.status === "declared" && trip.uit && trip.uitStartDate && trip.uitValidityDays) {
    return uitValidity(trip.uitStartDate, trip.uitValidityDays).expired ? "expired" : "declared";
  }
  return "waiting";
}

/** Active trips first: what the driver needs on the road now. */
export const TRIP_ORDER: Record<TripState, number> = { declared: 0, expired: 1, waiting: 2, delivered: 3, closed: 4 };
