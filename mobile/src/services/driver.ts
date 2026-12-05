/**
 * services/driver.ts
 *
 * What: the driver side's calls: who can drive, the driver's trips, the Delivered tap, and
 *       Send papers (a draft for the office plus its photos).
 *       These routes are public (drivers have no login), so they go without a token.
 * Why:  the driver screens never call fetch directly.
 */
import type { DocumentKind, Driver, DriverTrip } from "../types";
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

/** Send papers at loading: a draft with this driver and truck. 409 TOO_MANY_PAPERS after 5 waiting. */
export function startPapers(driverId: string, plate: string): Promise<DriverTrip> {
  return apiRequest<DriverTrip>("POST", `/drivers/${encodeURIComponent(driverId)}/shipments`, { auth: false, body: { plate } });
}

/** One photo for a trip; an invoice only on papers that are still in the office. */
export function sendTripPhoto(driverId: string, tripId: string, kind: DocumentKind, imageBase64: string): Promise<DriverTrip> {
  // Photos are a few MB on a mobile connection: allow more than the default 15 s.
  return apiRequest<DriverTrip>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/documents`, { auth: false, body: { kind, imageBase64 }, timeoutMs: 60_000 });
}

/** TRUCK CHANGED on a declared trip: waits as `truckChange` until the office tells ANAF. 409 SAME_PLATE. */
export function reportTruckChange(driverId: string, tripId: string, plate: string): Promise<DriverTrip> {
  return apiRequest<DriverTrip>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/truck-change`, { auth: false, body: { plate } });
}
