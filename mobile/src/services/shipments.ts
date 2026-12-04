/**
 * services/shipments.ts
 *
 * What: everything the operator screens do with shipments (routes in docs/PROJECT.md §2.6).
 * Why:  screens never touch the store or fetch directly; every write adds an audit entry.
 */
import type { Driver, DocumentKind, Shipment } from "../types";
import { API_BASE_URL } from "../config/api";
import { apiRequest } from "./apiClient";
import { getAccessToken } from "./tokenStorage";
import { seedData } from "./mockSeed";
import { isClean } from "../operator/inbox";
import { mustBeIn } from "./shipmentsCore";

// The backend serves every route except /extract and /confirm; those two stay mocked below.
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const path = (id: string, tail = "") => `/shipments/${encodeURIComponent(id)}${tail}`;

type Patch = Partial<Pick<Shipment, "partner" | "goods" | "transport" | "route" | "driverId">>;

/** Delivery confirmations of the mocked /confirm, laid over what the backend returns. */
const confirmed = new Map<string, "full" | "partial" | "rejected">();
const withConfirmation = (s: Shipment): Shipment => {
  const kind = confirmed.get(s.id);
  return kind ? { ...s, confirmation: kind, status: "closed" } : s;
};

export async function listShipments(): Promise<Shipment[]> {
  return (await apiRequest<Shipment[]>("GET", "/shipments")).map(withConfirmation);
}

export async function getShipment(id: string): Promise<Shipment> {
  return withConfirmation(await apiRequest<Shipment>("GET", path(id)));
}

export async function createShipment(): Promise<Shipment> {
  return apiRequest<Shipment>("POST", "/shipments");
}

/** `image` is the photo as base64 or a data: URL. */
export async function addDocument(id: string, kind: DocumentKind, image: string): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/documents"), { body: { kind, imageBase64: image }, timeoutMs: 30_000 });
}

/**
 * Fetches a URL and returns it as a data: URL (for <Image source={{ uri }}>).
 * shortcut: on Android release builds a bundled-asset URL may not be fetchable; fine on web and in dev.
 */
export async function urlToDataUrl(url: string, headers?: Record<string, string>): Promise<string> {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error("Could not load the image.");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not load the image."));
    reader.readAsDataURL(blob);
  });
}

/** A stored document's photo as a data URL. The route needs the login header, which <Image> cannot send. */
export async function fetchDocumentImage(uri: string): Promise<string> {
  if (uri.startsWith("data:") || !uri.startsWith("/")) return uri;
  // shortcut: no refresh on 401; the 3 s list poll keeps the cached access token fresh.
  const token = await getAccessToken();
  return urlToDataUrl(`${API_BASE_URL}${uri}`, token ? { Authorization: `Bearer ${token}` } : undefined);
}

const failedOnce = new Set<string>();

export async function readDocuments(id: string, opts: { failOnce?: boolean } = {}): Promise<Shipment> {
  // shortcut: the backend has no POST /shipments/:id/extract yet; fake the reading with the s-demo values, saved
  // through PATCH so the backend runs its own checks. Replace with the real route (and drop seedData) when it lands.
  await wait(1500);
  if (opts.failOnce && !failedOnce.has(id)) {
    failedOnce.add(id);
    throw new Error("Could not read the documents. Try again.");
  }
  const { partner, goods, transport, route } = seedData().shipments.find((x) => x.id === "s-demo")!;
  return apiRequest<Shipment>("PATCH", path(id), { body: { partner, goods, transport, route } });
}

export async function updateShipment(id: string, patch: Patch): Promise<Shipment> {
  return apiRequest<Shipment>("PATCH", path(id), { body: patch });
}

export async function listDrivers(): Promise<Driver[]> {
  return apiRequest<Driver[]>("GET", "/drivers");
}

export async function approveShipment(id: string): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/approve"));
}

/** Approves the clean ones and skips the rest. */
export async function approveAll(ids: string[]): Promise<Shipment[]> {
  const all = await listShipments();
  const clean = ids.filter((id) => all.some((s) => s.id === id && isClean(s)));
  return Promise.all(clean.map(approveShipment));
}

export async function getXml(id: string): Promise<{ xml: string; valid: boolean; errors: string[] }> {
  return apiRequest("GET", path(id, "/xml"));
}

/** ~2 s. ANAF refusal comes back as `needs_review` with checks on field `anaf`; ANAF down throws (502). */
export async function submitShipment(id: string): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/submit"), { timeoutMs: 30_000 });
}

export async function confirmDelivery(id: string, kind: "full" | "partial" | "rejected"): Promise<Shipment> {
  // shortcut: the backend has no POST /shipments/:id/confirm yet; remembered in memory only (gone on reload).
  const s = await getShipment(id);
  mustBeIn(s, ["delivered"], "Confirm only a delivered shipment");
  confirmed.set(id, kind);
  return withConfirmation(s);
}
