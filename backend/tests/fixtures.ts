/**
 * tests/fixtures.ts
 *
 * What: the test data: two drivers and eight shipments in every state (needs review with errors,
 *       clean, declared and expiring, on the road, closed without a UIT). Dates are relative to
 *       `now`, so UIT countdowns stay meaningful. createTestServer() inserts them.
 * Why:  the app itself starts empty (no demo data); tests need known shipments to work on.
 */
import { romanianDate } from "../src/modules/shipments/declaration";
import { declarationNeeded } from "../src/modules/shipments/declarationRule";
import type { FieldCheck, GoodsLine, Shipment } from "../src/modules/shipments/shipments.types";
import type { Db } from "../src/db/database";
import { insertDriver } from "../src/db/drivers.repo";
import { insertShipment } from "../src/db/shipments.repo";

export const TEST_DRIVERS = [{ id: "d-1", name: "Kovács István" }, { id: "d-2", name: "Pop Andrei" }];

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

export function testShipments(now: Date = new Date()): Shipment[] {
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

/** Inserts the test drivers and shipments into an empty database. */
export function seedTestData(db: Db): void {
  db.transaction(() => {
    for (const d of TEST_DRIVERS) insertDriver(db, d);
    for (const s of testShipments()) insertShipment(db, s);
  })();
}
