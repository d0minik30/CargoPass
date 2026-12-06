/**
 * web/services/shipments.ts
 *
 * What: everything the operator screens do with shipments (routes in docs/PROJECT.md §2.6).
 * Why:  screens never touch the store or fetch directly; every write adds an audit entry.
 */
import type { Driver, DocumentKind, Shipment, DriverWithCode } from "../../types";
import { API_BASE_URL } from "../../config/api";
import { ApiError, MODEL_READ_TIMEOUT_MS, apiRequest } from "../../services/apiClient";
import { getAccessToken } from "../../services/tokenStorage";
import { isClean } from "../logic/inbox";

const path = (id: string, tail = "") => `/shipments/${encodeURIComponent(id)}${tail}`;

type Patch = Partial<Pick<Shipment, "partner" | "goods" | "transport" | "route" | "driverId">>;

export async function listShipments(): Promise<Shipment[]> {
  return apiRequest<Shipment[]>("GET", "/shipments");
}

export async function getShipment(id: string): Promise<Shipment> {
  return apiRequest<Shipment>("GET", path(id));
}

export async function createShipment(): Promise<Shipment> {
  return apiRequest<Shipment>("POST", "/shipments");
}

/** Deletes a draft with its papers (only drafts: 409 otherwise). */
export async function deleteShipment(id: string): Promise<void> {
  await apiRequest<unknown>("DELETE", path(id));
}

export type OfficeSource = "buyer" | "supplier" | "carrier" | "office";

/** A photo or a PDF, as base64 or a data: URL; the backend takes exactly one of the two. */
export type PaperFile = { imageBase64: string } | { pdfBase64: string };

export async function addDocument(id: string, kind: DocumentKind, file: PaperFile, source?: OfficeSource): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/documents"), { body: { kind, ...file, ...(source ? { source } : {}) }, timeoutMs: 30_000 });
}

/** Removes one stored page; answers the shipment. 409 WRONG_STATUS outside draft / needs_review. */
export async function removeDocument(id: string, documentId: string): Promise<Shipment> {
  return apiRequest<Shipment>("DELETE", path(id, `/documents/${encodeURIComponent(documentId)}`));
}

/** BNR rate, lei per 1 unit, of `date` (YYYY-MM-DD) or the latest earlier day; omitted date = today. 404 when BNR has none. */
export async function getRate(currency: string, date?: string): Promise<{ currency: string; rate: number; date: string }> {
  return apiRequest("GET", `/exchange-rates/${encodeURIComponent(currency)}${date ? `?date=${encodeURIComponent(date)}` : ""}`);
}

/** Stores the pasted transport e-mail (empty text removes it). Draft / in review only. */
export async function setTransportRequest(id: string, text: string, source?: OfficeSource): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/request"), { body: { text, ...(source ? { source } : {}) } });
}

/**
 * Fetches a URL and returns it as a data: URL (for <Image source={{ uri }}>).
 * shortcut: on Android release builds a bundled-asset URL may not be fetchable; fine on web and in dev.
 */
export async function urlToDataUrl(url: string, headers?: Record<string, string>): Promise<string> {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new ApiError(response.status, "IMAGE_ERROR", "Could not load the image.");
  return blobToDataUrl(await response.blob());
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not load the image."));
    reader.readAsDataURL(blob);
  });
}

export type LoadedPaper = { type: "image"; dataUrl: string } | { type: "pdf"; blobUrl: string };

/** Loads a stored paper with the login header (which <Image> cannot send): a photo as a data URL,
 *  a PDF as a blob URL to open in the browser. */
export async function fetchDocument(uri: string): Promise<LoadedPaper> {
  if (uri.startsWith("data:") || !uri.startsWith("/")) return { type: "image", dataUrl: uri };
  const get = async (): Promise<LoadedPaper> => {
    const token = await getAccessToken();
    const response = await fetch(`${API_BASE_URL}${uri}`, { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
    if (!response.ok) throw new ApiError(response.status, "IMAGE_ERROR", "Could not load the paper.");
    const blob = await response.blob();
    if ((response.headers.get("content-type") ?? "").includes("application/pdf")) return { type: "pdf", blobUrl: URL.createObjectURL(blob) };
    return { type: "image", dataUrl: await blobToDataUrl(blob) };
  };
  try {
    return await get();
  } catch (caught) {
    if (!(caught instanceof ApiError) || caught.status !== 401) throw caught;
    await apiRequest("GET", "/me"); // cheap call; apiRequest refreshes the expired token
    return get();
  }
}

/** Frees the memory of PDFs loaded by fetchDocument; call when the screen that showed them closes. */
export function releasePapers(papers: Iterable<LoadedPaper | "error">): void {
  for (const paper of papers) if (paper !== "error" && paper.type === "pdf") URL.revokeObjectURL(paper.blobUrl);
}

const failedOnce = new Set<string>();

/** Reads the stored photos into the shipment (needs_review). Slow, so the timeout is long; `failOnce` is a dev switch. */
export async function readDocuments(id: string, opts: { failOnce?: boolean } = {}): Promise<Shipment> {
  if (opts.failOnce && !failedOnce.has(id)) {
    failedOnce.add(id);
    throw new Error("Could not read the documents. Try again.");
  }
  return apiRequest<Shipment>("POST", path(id, "/extract"), { timeoutMs: MODEL_READ_TIMEOUT_MS });
}

export async function updateShipment(id: string, patch: Patch): Promise<Shipment> {
  return apiRequest<Shipment>("PATCH", path(id), { body: patch });
}

export async function listDrivers(): Promise<Driver[]> {
  return apiRequest<Driver[]>("GET", "/drivers");
}

/** The office adds a driver by name (2-80 characters) and, optionally, their usual truck; 400 on a bad name or plate. Answers the login code, once. */
export async function createDriver(name: string, plate: string): Promise<DriverWithCode> {
  return apiRequest<DriverWithCode>("POST", "/drivers", { body: { name: name.trim(), plate: plate.trim() || null } });
}

/** A new login code for the driver: the old code and the phone logged in with it stop working. */
export async function renewDriverCode(id: string): Promise<DriverWithCode> {
  return apiRequest<DriverWithCode>("POST", `/drivers/${encodeURIComponent(id)}/code`);
}

/** Saves a driver's name and usual truck (empty = none); 400 on a bad name or plate. */
export async function updateDriver(id: string, name: string, plate: string): Promise<Driver> {
  return apiRequest<Driver>("PATCH", `/drivers/${encodeURIComponent(id)}`, { body: { name: name.trim(), plate: plate.trim() || null } });
}

/** Removes a driver; 409 DRIVER_BUSY while the driver is on an open shipment. */
export async function deleteDriver(id: string): Promise<void> {
  await apiRequest<unknown>("DELETE", `/drivers/${encodeURIComponent(id)}`);
}

export async function approveShipment(id: string): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/approve"));
}

/** Approves the clean ones still in review and skips the rest (already approved ones only need sending). */
export async function approveAll(ids: string[]): Promise<Shipment[]> {
  const all = await listShipments();
  const clean = ids.filter((id) => all.some((s) => s.id === id && s.status === "needs_review" && isClean(s)));
  return Promise.all(clean.map(approveShipment));
}

export async function getXml(id: string): Promise<{ xml: string; valid: boolean; errors: string[] }> {
  return apiRequest("GET", path(id, "/xml"));
}

/** ~2 s. ANAF refusal comes back as `needs_review` with checks on field `anaf`; ANAF down throws (502). */
export async function submitShipment(id: string): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/submit"), { timeoutMs: 30_000 });
}

/** Sends ANAF the new truck for the same UIT (~2 s). `plate` is the one the operator saw, so a driver's
 *  newer report in the meantime is not sent unseen; `note` (max 200 characters) goes with it. */
export async function approveVehicleChange(id: string, plate: string, note?: string): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/vehicle"), { body: note ? { plate, note } : { plate }, timeoutMs: 30_000 });
}

/** Drops the driver's truck change request; nothing goes to ANAF. */
export async function refuseVehicleChange(id: string): Promise<Shipment> {
  return apiRequest<Shipment>("DELETE", path(id, "/truck-change"));
}

/** `note` (max 200 characters) is sent to ANAF with a partial or rejected delivery. */
export async function confirmDelivery(id: string, kind: "full" | "partial" | "rejected", note?: string): Promise<Shipment> {
  return apiRequest<Shipment>("POST", path(id, "/confirm"), { body: { kind, note } });
}

/** Our company as declared to ANAF (the header shows it); asked once per page load. */
let company: Promise<{ name: string; cui: string }> | null = null;
export function getCompany(): Promise<{ name: string; cui: string }> {
  company ??= apiRequest<{ name: string; cui: string }>("GET", "/company").catch((error: unknown) => {
    company = null; // try again next time
    throw error;
  });
  return company;
}
