/**
 * app/services/driver.ts
 *
 * What: the driver side's calls: who can drive, the driver's trips, the Delivered tap, and
 *       Send papers (a draft for the office plus its photos).
 *       These routes are public (drivers have no login), so they go without a token.
 * Why:  the driver screens never call fetch directly.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DocumentKind, Driver, DriverTrip } from "../../types";
import type { Strings } from "../i18n/strings";
import { ApiError, MODEL_READ_TIMEOUT_MS, apiRequest } from "../../services/apiClient";
import { createSavedTrips } from "./savedTrips";

const saved = createSavedTrips(AsyncStorage);

const trips = (driverId: string) => `/drivers/${encodeURIComponent(driverId)}/trips`;

export function listDrivers(): Promise<Driver[]> {
  return apiRequest<Driver[]>("GET", "/drivers", { auth: false });
}

export function listMyTrips(driverId: string): Promise<DriverTrip[]> {
  return apiRequest<DriverTrip[]>("GET", trips(driverId), { auth: false });
}

/**
 * The driver's trips, saved on the phone after every good load. With no internet: the saved
 * copy and `offlineSince` (when it was saved), so the UIT still shows on the road. Other
 * errors (e.g. 404 after a reset), or no internet and nothing saved, throw as before.
 */
export async function loadMyTrips(driverId: string): Promise<{ trips: DriverTrip[]; offlineSince: string | null }> {
  try {
    const list = await listMyTrips(driverId);
    void saved.save(driverId, list);
    return { trips: list, offlineSince: null };
  } catch (error) {
    if (!(error instanceof ApiError && error.isNetworkError)) throw error;
    const copy = await saved.read(driverId);
    if (!copy) throw error;
    return { trips: copy.trips, offlineSince: copy.savedAt };
  }
}

/** "Not you?": drop this driver's saved trips from the phone. */
export const forgetSavedTrips = (driverId: string): Promise<void> => saved.forget(driverId);

/** "No internet · trips saved at 14:32" (today) or "... 4 Dec, 14:32". */
export function offlineMessage(savedAt: string, s: Strings): string {
  const at = new Date(savedAt);
  const time = at.toLocaleTimeString(s.locale, { hour: "2-digit", minute: "2-digit" });
  const day = at.toDateString() === new Date().toDateString() ? "" : `${at.toLocaleDateString(s.locale, { day: "numeric", month: "short" })}, `;
  return s.trips.offline(`${day}${time}`);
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
  // A few MB on a mobile connection, and the server reads the photo with the model before saving it.
  return apiRequest<DriverTrip>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/documents`, { auth: false, body: { kind, imageBase64 }, timeoutMs: MODEL_READ_TIMEOUT_MS });
}

/** TRUCK CHANGED on a declared trip: waits as `truckChange` until the office tells ANAF. 409 SAME_PLATE. */
export function reportTruckChange(driverId: string, tripId: string, plate: string): Promise<DriverTrip> {
  return apiRequest<DriverTrip>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/truck-change`, { auth: false, body: { plate } });
}
