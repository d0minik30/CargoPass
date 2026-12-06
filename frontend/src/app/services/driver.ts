/**
 * app/services/driver.ts
 *
 * What: the driver side's calls: log in with the office's code, the driver's trips, the
 *       Delivered tap, and Send papers (a draft for the office plus its photos).
 *       Every driver route sends that driver's own token; a 401 means the office gave a new
 *       code (or the session ended), so the phone goes back to the login screen.
 * Why:  the driver screens never call fetch directly.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DocumentKind, Driver, DriverTrip } from "../../types";
import { getDriverToken } from "../../services/tokenStorage";
import type { Strings } from "../i18n/strings";
import { ApiError, MODEL_READ_TIMEOUT_MS, apiRequest } from "../../services/apiClient";
import { createSavedTrips } from "./savedTrips";

const saved = createSavedTrips(AsyncStorage);

const trips = (driverId: string) => `/drivers/${encodeURIComponent(driverId)}/trips`;

let onLoggedOut: (() => void) | null = null;

/** The DriverContext registers here to learn that the server no longer takes this phone's token. */
export function setDriverLoggedOutHandler(handler: (() => void) | null): void {
  onLoggedOut = handler;
}

type Options = { body?: unknown; timeoutMs?: number };

/** A driver route with this phone's driver token. */
async function driverRequest<T>(method: "GET" | "POST", path: string, options: Options = {}): Promise<T> {
  const token = await getDriverToken();
  if (!token) {
    onLoggedOut?.();
    throw new ApiError(401, "LOGGED_OUT", "Log in with your code again.");
  }
  try {
    return await apiRequest<T>(method, path, { ...options, auth: false, bearer: token });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) onLoggedOut?.();
    throw error;
  }
}

/** The code the office gave this driver ("K7QM-4TXP"); 401 WRONG_CODE when it is not valid. */
export function loginDriver(code: string): Promise<{ driver: Driver; token: string }> {
  return apiRequest<{ driver: Driver; token: string }>("POST", "/drivers/login", { auth: false, body: { code } });
}

/** Who this phone's token belongs to now (the office may have renamed the driver). */
export function fetchMe(): Promise<Driver> {
  return driverRequest<Driver>("GET", "/drivers/me");
}

/** Ends this phone's session on the server. */
export function logoutDriver(): Promise<void> {
  return driverRequest<void>("POST", "/drivers/logout");
}

export function listMyTrips(driverId: string): Promise<DriverTrip[]> {
  return driverRequest<DriverTrip[]>("GET", trips(driverId));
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

/** Log out: drop this driver's saved trips from the phone. */
export const forgetSavedTrips = (driverId: string): Promise<void> => saved.forget(driverId);

/** "No internet · trips saved at 14:32" (today) or "... 4 Dec, 14:32". */
export function offlineMessage(savedAt: string, s: Strings): string {
  const at = new Date(savedAt);
  const time = at.toLocaleTimeString(s.locale, { hour: "2-digit", minute: "2-digit" });
  const day = at.toDateString() === new Date().toDateString() ? "" : `${at.toLocaleDateString(s.locale, { day: "numeric", month: "short" })}, `;
  return s.trips.offline(`${day}${time}`);
}

export async function markDelivered(driverId: string, tripId: string): Promise<void> {
  await driverRequest<unknown>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/delivered`);
}

/** Send papers at loading: a draft with this driver and truck. 409 TOO_MANY_PAPERS after 5 waiting. */
export function startPapers(driverId: string, plate: string): Promise<DriverTrip> {
  return driverRequest<DriverTrip>("POST", `/drivers/${encodeURIComponent(driverId)}/shipments`, { body: { plate } });
}

/** One page for a trip, a photo or a PDF (as on the office's Capture); an invoice only on papers still in the office. */
export function sendTripPage(driverId: string, tripId: string, kind: DocumentKind, page: { imageBase64: string } | { pdfBase64: string }): Promise<DriverTrip> {
  // A few MB on a mobile connection, and the server reads a photo with the model before saving it.
  return driverRequest<DriverTrip>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/documents`, { body: { kind, ...page }, timeoutMs: MODEL_READ_TIMEOUT_MS });
}

/** Every page of papers still in the office is sent: the server reads them on its own. */
export async function papersSent(driverId: string, tripId: string): Promise<void> {
  await driverRequest<DriverTrip>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/papers-sent`);
}

/** TRUCK CHANGED on a declared trip: waits as `truckChange` until the office tells ANAF. 409 SAME_PLATE. */
export function reportTruckChange(driverId: string, tripId: string, plate: string): Promise<DriverTrip> {
  return driverRequest<DriverTrip>("POST", `${trips(driverId)}/${encodeURIComponent(tripId)}/truck-change`, { body: { plate } });
}
