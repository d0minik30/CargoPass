/**
 * services/shipments.ts
 *
 * What: everything the operator screens do with shipments (routes in docs/PROJECT.md §2.6).
 * Why:  screens never touch the store or fetch directly; every write adds an audit entry.
 */
import type { AuditEntry, Driver, DocumentKind, Shipment } from "../types";
import { apiRequest } from "./apiClient";
import { getStoredUser } from "./tokenStorage";
import { mockStore } from "./mockStore";
import { mockUit, seedData } from "./mockSeed";
import { isClean } from "../operator/inbox";
import { applyLocalChecks, mustBeIn, normaliseNc } from "./shipmentsCore";

// shortcut: the backend routes are not ready; delete USE_MOCK and every mock branch when they land.
const USE_MOCK = true;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const path = (id: string, tail = "") => `/shipments/${encodeURIComponent(id)}${tail}`;

type Patch = Partial<Pick<Shipment, "partner" | "goods" | "transport" | "route" | "driverId">>;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// shortcut: the audit author is the stored login email, or "Operator" when nobody is stored (web demo).
async function who(): Promise<string> {
  try {
    return (await getStoredUser())?.email ?? "Operator";
  } catch {
    return "Operator";
  }
}

/** Reads the shipment, lets `change` edit it, appends the audit line, saves, and returns a copy. */
async function mutate(id: string, what: string, change: (s: Shipment) => void): Promise<Shipment> {
  const author = await who();
  const data = mockStore.read();
  const s = data.shipments.find((x) => x.id === id);
  if (!s) throw new Error("Shipment not found");
  change(s);
  const entry: AuditEntry = { at: new Date().toISOString(), who: author, what };
  s.audit.push(entry);
  mockStore.write(data);
  return structuredClone(s);
}

export async function listShipments(): Promise<Shipment[]> {
  if (USE_MOCK) return structuredClone(mockStore.read().shipments);
  return apiRequest<Shipment[]>("GET", "/shipments");
}

export async function getShipment(id: string): Promise<Shipment> {
  if (USE_MOCK) {
    const s = mockStore.read().shipments.find((x) => x.id === id);
    if (!s) throw new Error("Shipment not found");
    return structuredClone(s);
  }
  // shortcut: §2.6 has no GET /shipments/:id; find it in the list until it does.
  const s = (await listShipments()).find((x) => x.id === id);
  if (!s) throw new Error("Shipment not found");
  return s;
}

export async function createShipment(): Promise<Shipment> {
  if (!USE_MOCK) return apiRequest<Shipment>("POST", "/shipments");
  const data = mockStore.read();
  const s: Shipment = {
    id: `s-${Date.now().toString(36)}`, status: "draft", createdAt: today(), operationType: 10,
    partner: { name: null, country: null, taxId: null }, goods: [],
    transport: { plate: null, carrierName: null, carrierCountry: null, date: null },
    route: { borderCrossing: null, endAddress: "" }, documents: [], checks: [], declarationNeeded: null,
    driverId: null, uit: null, uitStartDate: null, uitValidityDays: null,
    confirmation: null, truckChange: null, audit: [{ at: new Date().toISOString(), who: await who(), what: "Shipment created" }],
  };
  data.shipments.unshift(s);
  mockStore.write(data);
  return structuredClone(s);
}

export async function addDocument(id: string, kind: DocumentKind, uri: string): Promise<Shipment> {
  // shortcut: real upload is multipart; the body shape is decided with the backend.
  if (!USE_MOCK) return apiRequest<Shipment>("POST", path(id, "/documents"), { body: { kind, uri } });
  return mutate(id, `Document added (${kind})`, (s) => void s.documents.push({ id: `${id}-${kind}-${s.documents.length}`, kind, uri }));
}

const failedOnce = new Set<string>();

export async function readDocuments(id: string, opts: { failOnce?: boolean } = {}): Promise<Shipment> {
  if (!USE_MOCK) return apiRequest<Shipment>("POST", path(id, "/extract"));
  await wait(1500);
  if (opts.failOnce && !failedOnce.has(id)) {
    failedOnce.add(id);
    throw new Error("Could not read the documents. Try again.");
  }
  const demo = seedData().shipments.find((x) => x.id === "s-demo")!;
  return mutate(id, "Fields read from the documents", (s) => {
    mustBeIn(s, ["draft", "needs_review"], "Read the documents of a draft or a shipment in review");
    Object.assign(s, { partner: demo.partner, goods: demo.goods, transport: demo.transport, route: demo.route, checks: demo.checks, declarationNeeded: demo.declarationNeeded });
    s.status = "needs_review";
  });
}

const LOCAL_CHECK = /^(transport\.plate|goods\.\d+\.(ncCode|grossKg))$/;

export async function updateShipment(id: string, patch: Patch): Promise<Shipment> {
  if (!USE_MOCK) return apiRequest<Shipment>("PATCH", path(id), { body: patch });
  return mutate(id, `Edited ${Object.keys(patch).join(", ")}`, (s) => {
    Object.assign(s, patch);
    for (const g of s.goods) if (g.ncCode) g.ncCode = normaliseNc(g.ncCode);
    s.checks = [...s.checks.filter((c) => !LOCAL_CHECK.test(c.field)), ...applyLocalChecks(s)];
  });
}

export async function listDrivers(): Promise<Driver[]> {
  // shortcut: §2.6 has no drivers route yet; the path below is a guess to replace.
  if (!USE_MOCK) return apiRequest<Driver[]>("GET", "/drivers");
  return structuredClone(mockStore.read().drivers);
}

function approve(s: Shipment): void {
  mustBeIn(s, ["needs_review"], "Approve only a shipment in review");
  if (s.checks.some((c) => c.level === "error")) throw new Error("Fix the errors before approving");
  s.status = "ready";
}

export async function approveShipment(id: string): Promise<Shipment> {
  if (!USE_MOCK) return apiRequest<Shipment>("POST", path(id, "/approve"));
  return mutate(id, "Approved", approve);
}

/** Approves the clean ones and skips the rest. */
export async function approveAll(ids: string[]): Promise<Shipment[]> {
  const all = await listShipments();
  const clean = ids.filter((id) => all.some((s) => s.id === id && isClean(s)));
  return Promise.all(clean.map(approveShipment));
}

const esc = (v: string | number | null): string => String(v ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function getXml(id: string): Promise<{ xml: string; valid: boolean; errors: string[] }> {
  if (!USE_MOCK) return apiRequest("GET", path(id, "/xml"));
  const s = await getShipment(id);
  const goods = s.goods.map((g) =>
    `    <bunuriTransportate codScopOperatiune="101" codTarifar="${esc(g.ncCode)}" denumireMarfa="${esc(g.description)}" cantitate="${esc(g.quantity)}" codUnitateMasura="${esc(g.unit)}" greutateNeta="${esc(g.netKg)}" greutateBruta="${esc(g.grossKg)}" valoareLeiFaraTva="${esc(g.valueLei)}"/>`);
  // shortcut: the XML is a readable preview of the example shape; no county code, no document lines.
  const xml = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<eTransport xmlns="mfp:anaf:dgti:eTransport:declaratie:v2" codDeclarant="90000650" refDeclarant="${esc(s.id)}">`,
    `  <notificare codTipOperatiune="${s.operationType}">`,
    ...goods,
    `    <partenerComercial codTara="${esc(s.partner.country)}" denumire="${esc(s.partner.name)}"/>`,
    `    <dateTransport nrVehicul="${esc(s.transport.plate)}" codTaraOrgTransport="${esc(s.transport.carrierCountry)}" denumireOrgTransport="${esc(s.transport.carrierName)}" dataTransport="${esc(s.transport.date)}"/>`,
    `    <locStartTraseuRutier codPtf="${esc(s.route.borderCrossing)}"/>`,
    `    <locFinalTraseuRutier>`,
    `      <locatie denumireStrada="${esc(s.route.endAddress)}"/>`,
    `    </locFinalTraseuRutier>`,
    `  </notificare>`,
    `</eTransport>`,
  ].join("\n");
  const errors = s.checks.filter((c) => c.level === "error").map((c) => c.message);
  return { xml, valid: errors.length === 0, errors };
}

export async function submitShipment(id: string): Promise<Shipment> {
  if (!USE_MOCK) return apiRequest<Shipment>("POST", path(id, "/submit"));
  await mutate(id, "Sent to ANAF", (s) => {
    mustBeIn(s, ["ready"], "Approve the shipment first");
    if (s.checks.some((c) => c.level === "error")) throw new Error("Fix the errors before sending");
    s.status = "submitted";
  });
  await wait(1000);
  const body14 = Array.from({ length: 14 }, () => "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 34)]).join("");
  return mutate(id, "UIT issued", (s) => {
    s.status = "declared";
    s.uit = mockUit(body14);
    s.uitStartDate = today();
    s.uitValidityDays = 15;
  });
}

export async function confirmDelivery(id: string, kind: "full" | "partial" | "rejected"): Promise<Shipment> {
  if (!USE_MOCK) return apiRequest<Shipment>("POST", path(id, "/confirm"), { body: { kind } });
  return mutate(id, `Delivery confirmed (${kind})`, (s) => {
    mustBeIn(s, ["delivered"], "Confirm only a delivered shipment");
    s.confirmation = kind;
    s.status = "closed";
  });
}

export function resetDemo(): void {
  mockStore.reset();
  failedOnce.clear();
}
