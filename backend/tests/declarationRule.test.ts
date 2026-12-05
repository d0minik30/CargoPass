/**
 * tests/declarationRule.test.ts
 *
 * Proves: a load over 500 kg or over 10,000 lei needs a declaration, with the reason; a load
 * under both does not; unknown weights/values give no answer yet; high-risk goods are named;
 * an edit recomputes the answer.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { declarationNeeded, highRiskGroup } from "../src/modules/shipments/declarationRule";
import type { GoodsLine, Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const line = (grossKg: number | null, valueLei: number | null, ncCode = "69072100"): GoodsLine =>
  ({ description: "x", ncCode, quantity: 1, unit: "KGM", netKg: grossKg, grossKg, valueLei });
const withGoods = (...goods: GoodsLine[]) => ({ goods }) as Shipment;

describe("declaration needed", () => {
  it("over 500 kg OR over 10,000 lei → needed, with the reason", () => {
    expect(declarationNeeded(withGoods(line(740, 9800), line(500, 3100)))).toEqual({
      required: true, reason: "1,240 kg > 500 kg and 12,900 lei > 10,000 lei · intra-EU acquisition · 15-day UIT",
    });
    expect(declarationNeeded(withGoods(line(80, 25000)))?.reason).toBe("25,000 lei > 10,000 lei · intra-EU acquisition · 15-day UIT");
    expect(declarationNeeded(withGoods(line(500, 10000)))).toEqual({ required: false, reason: "500 kg, 10,000 lei: below both thresholds" });
  });

  it("no answer while goods are unknown and the known part is under both limits", () => {
    expect(declarationNeeded(withGoods())).toBeNull();
    expect(declarationNeeded(withGoods(line(300, null)))).toBeNull();
    expect(declarationNeeded(withGoods(line(600, null)))?.required).toBe(true);
  });

  it("names high-risk goods (OPANAF 802/2022)", () => {
    expect(highRiskGroup("07020000")).toBe("vegetables");
    expect(highRiskGroup("72142000")).toBe("steel bars and rods");
    expect(highRiskGroup("69072100")).toBeNull();
    expect(declarationNeeded(withGoods(line(900, 1000, "22030001")))?.reason).toMatch(/· high-risk goods \(beverages\)$/);
  });
});

describe("recomputed on edit", () => {
  let server: TestServer;
  let operator: Session;
  beforeAll(async () => {
    server = await createTestServer();
    operator = await server.login(USER_A);
  });
  afterAll(async () => {
    await server.close();
  });

  it("PATCH goods → new answer", async () => {
    const response = await server.app.inject({
      method: "PATCH", url: "/shipments/s-demo", headers: operator.auth, payload: { goods: [line(400, 5000)] },
    });
    expect(response.json<Shipment>().declarationNeeded).toEqual({ required: false, reason: "400 kg, 5,000 lei: below both thresholds" });
  });
});
