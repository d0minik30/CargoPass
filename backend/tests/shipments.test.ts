/**
 * tests/shipments.test.ts
 *
 * Proves: the demo shipments are there on start; operators list, read, create,
 * edit, add documents and approve; edits re-run the field checks; status rules
 * block wrong moves; clients cannot set status or checks.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDemoShipments } from "../src/db/demoShipments";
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

interface ShipmentJson {
  id: string;
  status: string;
  driverId: string | null;
  transport: { plate: string | null };
  goods: Array<{ ncCode: string | null }>;
  documents: unknown[];
  checks: Array<{ field: string; level: string }>;
  audit: Array<{ who: string; what: string }>;
}

describe("shipments", () => {
  it("needs a login", async () => {
    expect((await server.app.inject({ method: "GET", url: "/shipments" })).statusCode).toBe(401);
  });

  it("lists the demo shipments and reads one", async () => {
    const list = (await call("GET", "/shipments")).json<ShipmentJson[]>();
    expect(list).toHaveLength(8);
    const demo = (await call("GET", "/shipments/s-demo")).json<ShipmentJson>();
    expect(demo.status).toBe("needs_review");
    expect(demo.checks.filter((c) => c.level === "error")).toHaveLength(2);
    expect((await call("GET", "/shipments/nope")).statusCode).toBe(404);
  });

  it("creates a draft with an audit line", async () => {
    const response = await call("POST", "/shipments");
    expect(response.statusCode).toBe(201);
    const s = response.json<ShipmentJson>();
    expect(s.status).toBe("draft");
    expect(s.audit[0]).toMatchObject({ who: USER_A, what: "Shipment created" });
    expect((await call("GET", `/shipments/${s.id}`)).statusCode).toBe(200);
  });

  it("fixing the planted errors clears them, keeps the warning and unlocks approve", async () => {
    expect((await call("POST", "/shipments/s-demo/approve")).json()).toMatchObject({ error: { code: "HAS_ERRORS" } });

    const demo = (await call("GET", "/shipments/s-demo")).json<ShipmentJson & { goods: object[]; transport: object }>();
    const goods = demo.goods.map((g, i) => (i === 1 ? { ...g, ncCode: "3824 5090", grossKg: 540 } : g));
    const fixed = await call("PATCH", "/shipments/s-demo", { transport: { ...demo.transport, plate: "HUABC123" }, goods });
    expect(fixed.statusCode).toBe(200);
    const s = fixed.json<ShipmentJson>();
    expect(s.goods[1]?.ncCode).toBe("38245090");
    expect(s.checks.some((c) => c.level === "error")).toBe(false);
    expect(s.checks).toContainEqual(expect.objectContaining({ field: "goods", level: "warning" }));

    // No driver yet: the UIT would have nobody to go to.
    expect((await call("POST", "/shipments/s-demo/approve")).json()).toMatchObject({ error: { code: "NO_DRIVER" } });
    await call("PATCH", "/shipments/s-demo", { driverId: "d-1" });
    const approved = await call("POST", "/shipments/s-demo/approve");
    expect(approved.json<ShipmentJson>().status).toBe("ready");

    // Editing an approved shipment sends it back to review.
    const edited = await call("PATCH", "/shipments/s-demo", { transport: { ...demo.transport, plate: "HUABC124" } });
    expect(edited.json<ShipmentJson>().status).toBe("needs_review");
  });

  it("writing fields on a draft moves it to review; assigning a driver alone does not", async () => {
    const draft = (await call("POST", "/shipments")).json<ShipmentJson>();
    expect((await call("PATCH", `/shipments/${draft.id}`, { driverId: "d-1" })).json<ShipmentJson>().status).toBe("draft");
    const edited = await call("PATCH", `/shipments/${draft.id}`, { route: { borderCrossing: 1, endAddress: "Str. Fabricii 12, Cluj-Napoca" } });
    expect(edited.json<ShipmentJson>().status).toBe("needs_review");
  });

  it("assigns a known driver only", async () => {
    expect((await call("PATCH", "/shipments/s-clean-1", { driverId: "d-2" })).json<ShipmentJson>().driverId).toBe("d-2");
    expect((await call("PATCH", "/shipments/s-clean-1", { driverId: "d-9" })).statusCode).toBe(400);
  });

  it("blocks edits after sending to ANAF and wrong approvals", async () => {
    const declared = await call("PATCH", "/shipments/s-road-1", { route: { borderCrossing: 2, endAddress: "x" } });
    expect(declared.statusCode).toBe(409);
    expect((await call("POST", "/shipments/s-road-1/approve")).statusCode).toBe(409);
    expect((await call("POST", "/shipments/s-road-1/documents", { kind: "cmr", uri: "x" })).statusCode).toBe(409);
  });

  it("rejects fields the client must not set", async () => {
    expect((await call("PATCH", "/shipments/s-clean-2", { status: "declared" })).statusCode).toBe(400);
    expect((await call("PATCH", "/shipments/s-clean-2", { uit: "6T1Q7E3U0R8T4R32" })).statusCode).toBe(400);
    expect((await call("PATCH", "/shipments/s-clean-2", {})).statusCode).toBe(400);
  });

  it("adds a document", async () => {
    const s = (await call("POST", "/shipments/s-clean-3/documents", { kind: "aviz", uri: "photo-1" })).json<ShipmentJson>();
    expect(s.documents).toHaveLength(3);
    expect(s.audit.at(-1)?.what).toBe("Document added (aviz)");
  });

  it("seeds only an empty table; reset puts the demo back", () => {
    expect(seedDemoShipments(server.ctx.db)).toBe(0);
    expect(seedDemoShipments(server.ctx.db, true)).toBe(8);
  });
});
