/**
 * services/driver.ts
 *
 * What: the driver side's calls: who can drive, the driver's trips, and the Delivered tap.
 *       These routes are public (drivers have no login), so they go without a token.
 * Why:  the driver screens never call fetch directly.
 */
import type { Driver, DriverTrip } from "../types";
import { apiRequest } from "./apiClient";

const trips = (driverId: string) => `/drivers/${encodeURIComponent(driverId)}/trips`;

export function listDrivers(): Promise<Driver[]> {
  return apiRequest<Driver[]>("GET", "/drivers", { auth: false });
}

export function listMyTrips(driverId: string): Promise<DriverTrip[]> {
  return apiRequest<DriverTrip[]>("GET", trips(driverId), { auth: false });
}

export async function markDelivered(driverId: string, tripId: string): Promise<void> {
  await apiRequest<unknown>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/delivered`, { auth: false });
}
