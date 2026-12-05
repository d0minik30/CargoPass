/**
 * tests/declaration.test.ts
 *
 * Proves: the XML we build passes ANAF's official XSD and business rules for clean
 * shipments; GET /shipments/:id/xml reports our field errors and ANAF's errors; fixing
 * the demo's planted problems makes it valid; approve re-checks on the server; the
 * unit and county lookups work.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { validateDeclaration } from "../src/modules/anaf/validator";
import { buildXml, splitAddress, unitCode } from "../src/modules/shipments/declaration";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let operator: Session;

beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
  server.app.inject({ method, url, headers: operator.auth, ...(payload ? { payload } : {}) });

interface XmlJson { xml: string; valid: boolean; errors: string[] }

describe("lookups", () => {
  it("maps unit text to UN/ECE codes", () => {
    expect(unitCode("kg")).toBe("KGM");
    expect(unitCode("Sack")).toBe("XBG");
    expect(unitCode("H87")).toBe("H87");
    expect(unitCode("pièces")).toBe("H87");
    expect(unitCode("unités")).toBe("C62");
    expect(unitCode("XPP")).toBe("XPP");
    expect(unitCode("bundles")).toBeNull();
    expect(unitCode(null)).toBeNull();
  });

  it("splits the delivery address and finds the county of a county seat", () => {
    expect(splitAddress("Str. Fabricii 12, Cluj-Napoca")).toEqual({ street: "Str. Fabricii 12", town: "Cluj-Napoca", county: "12" });
    expect(splitAddress("Calea Aradului 40, Timisoara").county).toBe("35");
    expect(splitAddress("Str. Mare 1, Florești").county).toBeNull();
    expect(splitAddress("no town").town).toBe("");
  });
});

describe("buildXml", () => {
  it("builds the demo documents' declaration so that ANAF's XSD and rules accept it", async () => {
    // The values of docs/etransport/demo-shipment/expected-declaration.xml.
    const s: Shipment = {
      id: "RE-2026-04817", status: "ready", createdAt: "2026-12-05T08:00:00.000Z", operationType: 10,
      partner: { name: "Musterbau Baustoffe GmbH", country: "DE", taxId: "DE123456789" },
      goods: [
        { description: "Fliesenkleber flexibel C2TE, 25 kg Sack", ncCode: "32149000", quantity: 40, unit: "Sack", netKg: 1000, grossKg: 1045, valueLei: 3681.5 },
        { description: "Fugenmörtel zementgrau, 5 kg Eimer", ncCode: "38245090", quantity: 48, unit: "Eimer", netKg: 240, grossKg: 275, valueLei: 2340.24 },
      ],
      transport: { plate: "CJ12ABC", carrierName: "TRANSCLUJ DEMO LOGISTIC SRL", carrierCountry: "RO", carrierCode: "90000669", date: "2026-12-05" },
      route: { borderCrossing: 38, endAddress: "Str. Exemplului 1, Cluj-Napoca" },
      documents: [
        { id: "d1", kind: "cmr", uri: "", number: "0047731", date: "2026-12-03" },
        { id: "d2", kind: "invoice", uri: "", number: "RE-2026-04817", date: "2026-12-03" },
      ],
      checks: [], declarationNeeded: null, driverId: null, uit: null, uitStartDate: null, uitValidityDays: null,
      confirmation: null, truckChange: null, audit: [],
    };
    const xml = buildXml(s);
    expect(xml).toContain('codUnitateMasura="XBG"');
    expect(xml).toContain('valoareLeiFaraTva="3681.5"');
    expect(xml).toContain('<documenteTransport tipDocument="10" numarDocument="0047731" dataDocument="2026-12-03"/>');
    expect(xml).toContain('<locatie codJudet="12" denumireLocalitate="Cluj-Napoca" denumireStrada="Str. Exemplului 1"/>');
    const result = await validateDeclaration(xml);
    expect(result.schemaErrors).toEqual([]);
    expect(result.ruleErrors).toEqual([]);
    expect(result.kind).toBe("notificare");
  });

  it("escapes text so a supplier name cannot break the XML", () => {
    const xml = buildXml({
      id: "x", status: "draft", createdAt: "", operationType: 10, partner: { name: `A & B "<GmbH>"`, country: "DE", taxId: null },
      goods: [], transport: { plate: null, carrierName: null, carrierCountry: null, date: null }, route: { borderCrossing: null, endAddress: "" },
      documents: [], checks: [], declarationNeeded: null, driverId: null, uit: null, uitStartDate: null, uitValidityDays: null,
      confirmation: null, truckChange: null, audit: [],
    });
    expect(xml).toContain('denumire="A &amp; B &quot;&lt;GmbH&gt;&quot;"');
  });
});

describe("GET /shipments/:id/xml", () => {
  it("a clean shipment is valid for ANAF", async () => {
    const body = (await call("GET", "/shipments/s-clean-1/xml")).json<XmlJson>();
    expect(body).toMatchObject({ valid: true, errors: [] });
    expect(body.xml).toContain('codOrgTransport="90000669"');
  });

  it("the demo shows our field errors and ANAF's, and is valid once fixed", async () => {
    const before = (await call("GET", "/shipments/s-demo/xml")).json<XmlJson>();
    expect(before.valid).toBe(false);
    expect(before.errors).toContain("transport.plate: No spaces allowed");
    expect(before.errors).toContain("goods.1.ncCode: NC code is missing");
    expect(before.errors.some((e) => e.includes("nrVehicul"))).toBe(true); // ANAF's XSD agrees

    const demo = (await call("GET", "/shipments/s-demo")).json<Shipment>();
    const goods = demo.goods.map((g, i) => (i === 1 ? { ...g, ncCode: "38245090", grossKg: 540 } : g));
    // The app sends transport without carrierCode: the stored one must stay.
    const { carrierCode: _kept, ...transport } = demo.transport;
    await call("PATCH", "/shipments/s-demo", { transport: { ...transport, plate: "HUABC123" }, goods });
    const after = (await call("GET", "/shipments/s-demo/xml")).json<XmlJson>();
    expect(after).toMatchObject({ valid: true, errors: [] });
  });

  it("answers 404 for an unknown shipment and 401 without a login", async () => {
    expect((await call("GET", "/shipments/nope/xml")).statusCode).toBe(404);
    expect((await server.app.inject({ method: "GET", url: "/shipments/s-demo/xml" })).statusCode).toBe(401);
  });
});

describe("approve re-checks on the server", () => {
  it("an empty draft cannot be approved and its missing fields turn red", async () => {
    const draft = (await call("POST", "/shipments")).json<Shipment>();
    await call("PATCH", `/shipments/${draft.id}`, { partner: { name: null, country: "RO", taxId: null } });
    // Force review status as document reading would.
    server.ctx.db.prepare("UPDATE shipments SET status = 'needs_review' WHERE id = ?").run(draft.id);

    const approve = await call("POST", `/shipments/${draft.id}/approve`);
    expect(approve.statusCode).toBe(409);
    const fields = (await call("GET", `/shipments/${draft.id}`)).json<Shipment>().checks.filter((c) => c.level === "error").map((c) => c.field);
    expect(fields).toEqual(expect.arrayContaining(["partner.name", "partner.country", "transport.plate", "route.borderCrossing", "documents"]));
  });
});
