/**
 * tests/noUit.test.ts
 *
 * Proves the "no UIT needed" path (below 500 kg and 10,000 lei): sending to ANAF is refused
 * (no wasted UIT), the approved trip is on the driver's phone with the reason, Delivered works
 * without a UIT, and the operator's confirmation closes it without any ANAF message. A load that
 * needs a UIT still cannot be delivered before it has one.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findShipment, insertShipment } from "../src/db/shipments.repo";
import { declarationNeeded } from "../src/modules/shipments/declarationRule";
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

const post = (url: string, payload?: object, auth = true) =>
  server.app.inject({ method: "POST", url, payload, headers: auth ? operator.auth : {} });

/** An approved copy of the clean demo shipment, with the given load, assigned to d-1. */
function approved(id: string, grossKg: number, valueLei: number): void {
  const s = structuredClone(findShipment(server.ctx.db, "s-clean-1")!) as Shipment;
  s.id = id;
  s.status = "ready";
  s.driverId = "d-1";
  s.goods = [{ ...s.goods[0]!, netKg: grossKg - 10, grossKg, valueLei }];
  s.declarationNeeded = declarationNeeded(s); // as approve leaves it
  insertShipment(server.ctx.db, s);
}

describe("no UIT needed", () => {
  it("is never sent to ANAF; the driver drives and delivers it; the office closes it", async () => {
    approved("s-small", 420, 6200);

    const send = await post("/shipments/s-small/submit");
    expect(send.statusCode).toBe(409);
    expect(send.json<{ error: { code: string; message: string } }>().error).toMatchObject({
      code: "NOT_NEEDED",
      message: "No UIT needed (420 kg, 6,200 lei: below both thresholds): nothing to send to ANAF",
    });
    expect(findShipment(server.ctx.db, "s-small")!.status).toBe("ready");

    const trips = (await server.app.inject({ headers: server.driverAuth("d-1"), method: "GET", url: "/drivers/d-1/trips" })).json<Array<{ id: string; status: string; uit: string | null; declarationNeeded: unknown }>>();
    expect(trips.find((t) => t.id === "s-small")).toMatchObject({
      status: "ready", uit: null, declarationNeeded: { required: false, reason: "420 kg, 6,200 lei: below both thresholds", grossKg: 420 },
    });

    expect((await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/trips/s-small/delivered" })).json()).toMatchObject({ status: "delivered" });

    const closed = (await post("/shipments/s-small/confirm", { kind: "full" })).json<Shipment>();
    expect(closed).toMatchObject({ status: "closed", confirmation: "full", uit: null });
    expect(closed.audit.at(-1)?.what).toBe("Delivery confirmed (full); no UIT needed, nothing sent to ANAF");
  });

  it("a load that needs a UIT cannot be delivered before it has one", async () => {
    approved("s-big", 1800, 21400);
    expect(findShipment(server.ctx.db, "s-big")!.declarationNeeded?.required).toBe(true);
    const response = await server.app.inject({ headers: server.driverAuth("d-1"), method: "POST", url: "/drivers/d-1/trips/s-big/delivered" });
    expect(response.statusCode).toBe(409);
  });
});
