/**
 * tests/bnrRates.test.ts
 *
 * Proves: BNR's XML is read (multipliers too); a weekend uses the latest earlier day and early
 * January the year before; BNR down or an unknown currency gives no rate; a year is fetched once;
 * reading an EUR invoice converts its values to lei; GET /exchange-rates answers operators.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBnrRates, parseBnrXml, type ExchangeRates } from "../src/modules/rates/bnrRates";
import { extractShipment } from "../src/modules/shipments/extract";
import { READ_TASK_ID } from "../src/modules/shipments/extraction";
import { createTestAi, testReading } from "./mockAi";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import type { AuthUser } from "../src/middleware/authGuard";
import { defineTask } from "../src/modules/ai/tasks/types";
import { z } from "zod";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const bnrYear = (cubes: string) =>
  `<?xml version="1.0" encoding="utf-8"?><DataSet xmlns="http://www.bnr.ro/xsd"><Body><Subject>Reference rates</Subject><OrigCurrency>RON</OrigCurrency>${cubes}</Body></DataSet>`;
const XML_2026 = bnrYear(`
  <Cube date="2026-12-03"><Rate currency="EUR">4.9712</Rate><Rate currency="HUF" multiplier="100">1.2650</Rate></Cube>
  <Cube date="2026-12-04"><Rate currency="EUR">4.9750</Rate><Rate currency="HUF" multiplier="100">1.2700</Rate></Cube>`);
const XML_2025 = bnrYear(`<Cube date="2025-12-31"><Rate currency="EUR">4.9700</Rate></Cube>`);

function fakeBnr() {
  const urls: string[] = [];
  const fetchFn = (async (url: string) => {
    urls.push(url);
    const body = url.endsWith("2026.xml") ? XML_2026 : url.endsWith("2025.xml") ? XML_2025 : "";
    return new Response(body, { status: body ? 200 : 404 });
  }) as unknown as typeof fetch;
  return { fetchFn, urls };
}

describe("BNR rates", () => {
  it("reads rates per unit, multipliers included", () => {
    const days = parseBnrXml(XML_2026);
    expect(days.get("2026-12-04")?.get("EUR")).toBe(4.975);
    expect(days.get("2026-12-04")?.get("HUF")).toBeCloseTo(0.0127, 6);
  });

  it("a weekend uses Friday; early January the last rate of the year before", async () => {
    const rates = createBnrRates(fakeBnr().fetchFn);
    expect(await rates("eur", "2026-12-06")).toEqual({ currency: "EUR", rate: 4.975, date: "2026-12-04" });
    expect(await rates("EUR", "2026-12-03")).toMatchObject({ rate: 4.9712, date: "2026-12-03" });
    expect(await rates("EUR", "2026-01-01")).toEqual({ currency: "EUR", rate: 4.97, date: "2025-12-31" });
  });

  it("BNR down or an unknown currency: no rate; a year is fetched once", async () => {
    const down = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
    expect(await createBnrRates(down)("EUR", "2026-12-04")).toBeNull();
    const bnr = fakeBnr();
    const rates = createBnrRates(bnr.fetchFn);
    expect(await rates("XYZ", "2026-12-04")).toBeNull();
    await rates("EUR", "2026-12-04");
    await rates("HUF", "2026-12-04");
    expect(bnr.urls.filter((u) => u.endsWith("2026.xml"))).toHaveLength(1);
  });

  it("asks BNR's rates host; an HTML page instead of the XML means no rate", async () => {
    const bnr = fakeBnr();
    await createBnrRates(bnr.fetchFn)("EUR", "2026-12-04");
    expect(bnr.urls[0]).toBe("https://curs.bnr.ro/files/xml/years/nbrfxrates2026.xml");
    const home = (async () => new Response("<!doctype html><html lang=\"ro\"><title>BNR</title></html>", { status: 200 })) as unknown as typeof fetch;
    expect(await createBnrRates(home)("EUR", "2026-12-04")).toBeNull();
  });
});

describe("in the backend", () => {
  let server: TestServer;
  let operator: Session;
  beforeAll(async () => {
    server = await createTestServer();
    operator = await server.login(USER_A);
    server.ctx.rates = createBnrRates(fakeBnr().fetchFn);
  });
  afterAll(async () => {
    await server.close();
  });

  it("reading an EUR invoice converts its values to lei at the invoice date's rate", async () => {
    const s = (await server.app.inject({ method: "POST", url: "/shipments", headers: operator.auth })).json<Shipment>();
    const withDoc = (await server.app.inject({
      method: "POST", url: `/shipments/${s.id}/documents`, headers: operator.auth,
      payload: { kind: "invoice", imageBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==" },
    })).json<Shipment>();
    expect(withDoc.documents).toHaveLength(1);
    const invoice = testReading("invoice", "2026-12-04");
    invoice.goods = invoice.goods.map((g) => ({ ...g, value: 1000, currency: "EUR" }));
    invoice.totalValue = 2100; // EUR, like the lines: 100 EUR more than they add up to
    const task = defineTask({
      id: READ_TASK_ID, description: "test", acceptsImage: true, redactInput: false,
      inputSchema: z.object({ kind: z.string(), imageBase64: z.string() }).strict(),
      userText: () => "", systemPrompt: () => "read", outputSchema: () => z.unknown(), outputJsonSchema: () => ({}),
    });
    const read = await extractShipment({ ...server.ctx, ai: createTestAi(() => invoice) }, operator.user as AuthUser, s.id, { info: () => {}, warn: () => {} }, task);
    expect(read.goods.map((g) => g.valueLei)).toEqual([4975, 4975]);
    expect(read.checks).toContainEqual({ field: "goods", level: "warning", message: "Values in EUR converted to lei at the BNR rate of 2026-12-04: 4.975 (check that the invoice is in EUR)" });
    expect(read.checks.some((c) => c.message.includes("not in lei"))).toBe(false);
    // The invoice total is converted at the same rate before the completeness check.
    expect(read.checks.map((c) => c.message)).toContain("Lines add up to 9950, the invoice total says 10447.5: a line may be missing or misread");
  });

  it("GET /exchange-rates/:currency for operators; 404 without a rate", async () => {
    const ok = await server.app.inject({ method: "GET", url: "/exchange-rates/EUR?date=2026-12-05", headers: operator.auth });
    expect(ok.json()).toEqual({ currency: "EUR", rate: 4.975, date: "2026-12-04" });
    expect((await server.app.inject({ method: "GET", url: "/exchange-rates/XYZ?date=2026-12-05", headers: operator.auth })).statusCode).toBe(404);
    expect((await server.app.inject({ method: "GET", url: "/exchange-rates/EUR" })).statusCode).toBe(401);
    const none: ExchangeRates = async () => null;
    server.ctx.rates = none;
    expect((await server.app.inject({ method: "GET", url: "/exchange-rates/EUR", headers: operator.auth })).statusCode).toBe(404);
  });
});
