/**
 * db/demoShipments.ts
 *
 * What: the demo shipments, the same ones as the app's frontend/src/web/services/mockSeed.ts.
 *       Dates are relative to `now`, so UIT countdowns stay meaningful.
 * Why:  the operator and driver apps show real backend data right after setup.
 *       Inserted once, when the shipments table is empty;
 *       `npm run seed -- --reset-shipments` puts them back.
 *       s-demo also gets the photos of its invoice and CMR (the app's demo images).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { romanianDate } from "../modules/shipments/declaration";
import { declarationNeeded } from "../modules/shipments/declarationRule";
import type { FieldCheck, GoodsLine, Shipment } from "../modules/shipments/shipments.types";
import type { Db } from "./database";
import { insertDocumentImage } from "./documentImages.repo";
import { countShipments, deleteAllShipments, findShipment, insertShipment, saveShipmentDates } from "./shipments.repo";

/** The app's demo documents (Fliesen Weber invoice + CMR), from src/db or dist/db alike. */
const DEMO_PHOTO_DIR = join(__dirname, "..", "..", "..", "frontend", "assets", "demo");
const DEMO_PHOTOS = [
  { documentId: "s-demo-inv", file: "invoice-fliesen-weber.png" },
  { documentId: "s-demo-cmr", file: "cmr-fliesen-weber.png" },
];

/** The Romanian date `daysAgo` days before `now`. */
const isoDay = (now: Date, daysAgo: number): string => {
  const d = new Date(`${romanianDate(now)}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
};

/** ANAF UIT: 14 characters + the last two digits of their ASCII sum (as modules/anaf/uit.ts). */
const uit = (body14: string): string =>
  body14 + String([...body14].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 100).padStart(2, "0");

const line = (description: string, ncCode: string | null, kg: number, valueLei: number, grossKg = kg + 20): GoodsLine =>
  ({ description, ncCode, quantity: kg, unit: "KGM", netKg: kg, grossKg, valueLei });

export function demoShipments(now: Date = new Date()): Shipment[] {
  const day = (n: number) => isoDay(now, n);
  const at = (n: number) => `${day(n)}T08:00:00.000Z`;
  const base = (id: string, status: Shipment["status"], partner: string, country: string, taxId: string, end: string, plate: string | null, goods: GoodsLine[], days: number): Shipment => ({
    id, status, createdAt: at(days), operationType: 10,
    partner: { name: partner, country, taxId },
    goods,
    // 90000669: ANAF's own test CUI (as in docs/etransport/demo-shipment), so BR-043 passes.
    transport: { plate, carrierName: "Transcarpat SRL", carrierCountry: "RO", carrierCode: "90000669", date: day(days) },
    route: { borderCrossing: 1, endAddress: end },
    documents: [{ id: `${id}-inv`, kind: "invoice", uri: "" }, { id: `${id}-cmr`, kind: "cmr", uri: "" }],
    checks: [], declarationNeeded: null, // computed for all at the end
    driverId: null, uit: null, uitStartDate: null, uitValidityDays: null,
    confirmation: null, truckChange: null, audit: [{ at: at(days), who: "Reader", what: "Fields read from the documents" }],
  });
  const okChecks = (): FieldCheck[] => [{ field: "transport.plate", level: "ok", message: "Plate format is valid" }];
  const declared = (id: string, partner: string, country: string, taxId: string, end: string, plate: string, goods: GoodsLine[], days: number, driverId: string, uitBody: string): Shipment =>
    ({ ...base(id, "declared", partner, country, taxId, end, plate, goods, days), checks: okChecks(), driverId, uit: uit(uitBody), uitStartDate: day(days), uitValidityDays: 15 });
  const clean = (id: string, partner: string, country: string, taxId: string, end: string, plate: string, goods: GoodsLine[], driverId: string): Shipment =>
    ({ ...base(id, "needs_review", partner, country, taxId, end, plate, goods, 0), checks: okChecks(), driverId });

  const demo: Shipment = {
    ...base("s-demo", "needs_review", "Fliesen Weber GmbH", "DE", "DE287451903", "Str. Fabricii 12, Cluj-Napoca",
      "HU ABC 123", [line("Ceramic floor tiles 60x60", "69072100", 720, 9800, 740), line("Tile adhesive, 25 kg bags", null, 480, 3100, 500)], 0),
    checks: [
      { field: "transport.plate", level: "error", message: "No spaces allowed" },
      { field: "goods.1.ncCode", level: "error", message: "NC code is missing" },
      { field: "goods", level: "warning", message: "Gross weight 1240 kg differs from CMR 1180 kg" },
    ],
  };

  const notNeeded: Shipment = {
    ...base("s-not-needed", "closed", "Kovács Építő Kft.", "HU", "HU12345678", "Str. Garii 3, Oradea", "BH07XYZ",
      [line("Cement sealant, 20 kg", "32141010", 420, 6200, 430)], 6),
    checks: okChecks(), driverId: "d-2",
  };

  const all = [
    demo,
    clean("s-clean-1", "Dachstein Bau GmbH", "AT", "ATU54218307", "Str. Industriilor 8, Arad", "AR21MKT", [line("Roof tiles, concrete", "68101100", 1800, 21400)], "d-1"),
    clean("s-clean-2", "Mátra Fa Kft.", "HU", "HU23871945", "Str. Pădurii 5, Satu Mare", "SM05TRK", [line("Pine timber boards", "44071200", 2400, 17900)], "d-2"),
    clean("s-clean-3", "Stahl Lang GmbH", "DE", "DE311905672", "Calea Aradului 40, Timișoara", "TM33BCD", [line("Steel mesh panels", "73142000", 1500, 15200)], "d-1"),
    declared("s-expiring", "Weinberg Metall GmbH", "AT", "ATU61547802", "Str. Uzinei 2, Baia Mare", "MM11ZRT", [line("Aluminium profiles", "76042100", 960, 12800)], 14, "d-1", "4K7PQ2XRT9M3LF"),
    declared("s-road-1", "Szabó Gép Kft.", "HU", "HU98124356", "Str. Cuza Vodă 19, Oradea", "BH07XYZ", [line("Garden tools, mixed", "82011000", 640, 8700)], 2, "d-2", "8K3MXT6W2Q9D4F"),
    declared("s-road-2", "Kraus Elektro GmbH", "DE", "DE402716395", "Bd. Eroilor 7, Cluj-Napoca", "CJ12ABC", [line("Electrical cable drums", "85444290", 1100, 24600)], 1, "d-1", "4P7RCN1V8H2L5E"),
    notNeeded,
  ];
  return all.map((s) => ({ ...s, declarationNeeded: declarationNeeded(s) }));
}

/** Inserts the demo shipments when there are none (or always, with `reset`). */
export function seedDemoShipments(db: Db, reset = false): number {
  if (!reset && countShipments(db) > 0) return 0;
  const shipments = demoShipments();
  const photos = DEMO_PHOTOS.map((p) => ({ ...p, data: readDemoPhoto(p.file) })).filter((p) => p.data !== null);
  const demo = shipments.find((s) => s.id === "s-demo")!;
  for (const doc of demo.documents) {
    if (photos.some((p) => p.documentId === doc.id)) doc.uri = `/shipments/s-demo/documents/${doc.id}/image`;
  }
  db.transaction(() => {
    if (reset) deleteAllShipments(db); // photos go with them (ON DELETE CASCADE)
    for (const s of shipments) insertShipment(db, s);
    for (const p of photos) insertDocumentImage(db, p.documentId, "s-demo", { mediaType: "image/png", data: p.data! });
  })();
  return shipments.length;
}

/** null when the app folder is not next to the backend (e.g. a backend-only deploy): no photo then. */
function readDemoPhoto(file: string): Buffer | null {
  try {
    return readFileSync(join(DEMO_PHOTO_DIR, file));
  } catch {
    return null;
  }
}

const DAY_MS = 86_400_000;
const ISO_START = /^\d{4}-\d{2}-\d{2}/;

/** Every date in the shipment ("2026-12-04", "2026-12-04T08:00:00.000Z") moved by `days`. */
function shiftDates<T>(value: T, days: number): T {
  if (typeof value === "string" && ISO_START.test(value)) {
    const moved = new Date(Date.parse(value) + days * DAY_MS).toISOString();
    return (value.length === 10 ? moved.slice(0, 10) : moved) as T;
  }
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, days)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftDates(v, days)])) as T;
  }
  return value;
}

/**
 * Keeps the demo relative to today: a demo shipment seeded N days ago has all its dates moved
 * N days on (transport date, UIT start, audit times...), so the countdowns read the same on
 * demo day as on seeding day. Runs on every server start; operators' own shipments are untouched.
 */
export function refreshDemoDates(db: Db, now: Date = new Date()): number {
  let moved = 0;
  for (const fresh of demoShipments(now)) {
    const s = findShipment(db, fresh.id);
    if (!s) continue;
    const days = Math.round((Date.parse(fresh.createdAt) - Date.parse(s.createdAt)) / DAY_MS);
    if (days === 0) continue;
    saveShipmentDates(db, shiftDates(s, days));
    moved++;
  }
  return moved;
}
