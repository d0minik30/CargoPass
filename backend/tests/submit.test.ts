/**
 * tests/submit.test.ts
 *
 * Proves: POST /shipments/:id/submit sends an approved shipment to the ANAF simulator and
 * stores a valid UIT; ANAF's refusal sends it back to review with ANAF's messages; a busy
 * ANAF leaves it `submitted` and a second submit only polls; ANAF down changes nothing;
 * a double click uploads once.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AnafClient } from "../src/modules/anaf/anafClient";
import { createSimulatedAnafClient } from "../src/modules/anaf/simulatedAnafClient";
import { isValidUit } from "../src/modules/anaf/uit";
import { demoShipments } from "../src/db/demoShipments";
import { insertShipment } from "../src/db/shipments.repo";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { submitShipment } from "../src/modules/shipments/submit";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

let server: TestServer;
let operator: Session;

beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
  server.ctx.anaf = createSimulatedAnafClient(server.ctx.db, { processingMs: 0 });
});
afterAll(async () => {
  await server.close();
});

const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
  server.app.inject({ method, url, headers: operator.auth, ...(payload ? { payload } : {}) });

const approve = async (id: string) => expect((await call("POST", `/shipments/${id}/approve`)).statusCode).toBe(200);

describe("POST /shipments/:id/submit", () => {
  it("an approved shipment gets a valid UIT from ANAF", async () => {
    await approve("s-clean-1");
    const response = await call("POST", "/shipments/s-clean-1/submit");
    expect(response.statusCode).toBe(200);
    const s = response.json<Shipment>();
    expect(s.status).toBe("declared");
    expect(isValidUit(s.uit!)).toBe(true);
    expect(s.uitStartDate).toBe(s.transport.date);
    expect(s.uitValidityDays).toBe(15);
    expect(s.audit.map((a) => a.what)).toEqual(expect.arrayContaining([expect.stringMatching(/^Sent to ANAF/), `UIT issued by ANAF: ${s.uit}`]));
  });

  it("refuses a shipment that is not approved", async () => {
    const response = await call("POST", "/shipments/s-demo/submit");
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe("WRONG_STATUS");
  });

  it("ANAF's refusal sends it back to review with ANAF's messages, cleared by the next edit", async () => {
    const s = (await call("GET", "/shipments/s-clean-2")).json<Shipment>();
    await approve("s-clean-2");
    // A mistake our checks cannot see: the XML reaches ANAF with a bad carrier CUI (BR-043).
    const real = server.ctx.anaf;
    server.ctx.anaf = { ...real, upload: (xml, ...rest) => real.upload(xml.replace(/codOrgTransport="\d+"/, 'codOrgTransport="NOT-A-CUI"'), ...rest) };
    const refused = (await call("POST", "/shipments/s-clean-2/submit")).json<Shipment>();
    server.ctx.anaf = real;
    expect(refused.status).toBe("needs_review");
    expect(refused.uit).toBeNull();
    expect(refused.checks.some((c) => c.field === "anaf" && c.message.includes("BR-043"))).toBe(true);

    const fixed = (await call("PATCH", "/shipments/s-clean-2", { transport: { ...s.transport, carrierCode: "90000669" } })).json<Shipment>();
    expect(fixed.checks.some((c) => c.field === "anaf")).toBe(false);
  });

  it("a busy ANAF leaves it submitted; submitting again only asks for the status", async () => {
    // A controllable clock: ANAF stays "in prelucrare" until the test moves time on.
    let clock = Date.now();
    const slow = createSimulatedAnafClient(server.ctx.db, { processingMs: 60_000, now: () => clock });
    let uploads = 0;
    server.ctx.anaf = { ...slow, upload: (...args) => (uploads++, slow.upload(...args)) };
    await approve("s-clean-3");

    const first = await submitShipment(server.ctx, { ...operator.user, role: "user" }, "s-clean-3", { intervalMs: 10, maxWaitMs: 0 });
    expect(first.status).toBe("submitted");
    clock += 61_000;
    const second = (await call("POST", "/shipments/s-clean-3/submit")).json<Shipment>();
    expect(second.status).toBe("declared");
    expect(uploads).toBe(1);
    server.ctx.anaf = createSimulatedAnafClient(server.ctx.db, { processingMs: 0 });
  });

  it("ANAF down: 502 and the shipment stays ready", async () => {
    const real = server.ctx.anaf;
    const down: AnafClient = { ...real, upload: async () => { throw new Error("ECONNREFUSED"); } };
    server.ctx.anaf = down;
    // A valid declared demo shipment, put back to "ready" for this test.
    server.ctx.db.prepare("UPDATE shipments SET status = 'ready' WHERE id = 's-road-2'").run();
    const created = { id: "s-road-2" };

    const response = await call("POST", `/shipments/${created.id}/submit`);
    expect(response.statusCode).toBe(502);
    expect(response.json().error.message).not.toContain("ECONNREFUSED");
    expect((await call("GET", `/shipments/${created.id}`)).json<Shipment>().status).toBe("ready");
    server.ctx.anaf = real;
  });

  it("a ready shipment whose driver was removed is not sent", async () => {
    insertShipment(server.ctx.db, { ...demoShipments().find((s) => s.id === "s-clean-1")!, id: "s-no-driver" });
    await approve("s-no-driver");
    await call("PATCH", "/shipments/s-no-driver", { driverId: null });
    const response = await call("POST", "/shipments/s-no-driver/submit");
    expect(response.json()).toMatchObject({ error: { code: "NO_DRIVER" } });
    expect((await call("GET", "/shipments/s-no-driver")).json<Shipment>().status).toBe("ready");
  });

  it("a double click uploads only once", async () => {
    let uploads = 0;
    const real = server.ctx.anaf;
    server.ctx.anaf = { ...real, upload: (...args) => (uploads++, real.upload(...args)) };
    const demo = (await call("GET", "/shipments/s-demo")).json<Shipment>();
    const goods = demo.goods.map((g, i) => (i === 1 ? { ...g, ncCode: "38245090", grossKg: 540 } : g));
    await call("PATCH", "/shipments/s-demo", { transport: { ...demo.transport, plate: "HUABC123" }, goods, driverId: "d-1" });
    await approve("s-demo");

    const [a, b] = await Promise.all([call("POST", "/shipments/s-demo/submit"), call("POST", "/shipments/s-demo/submit")]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect(uploads).toBe(1);
    server.ctx.anaf = real;
  });
});
