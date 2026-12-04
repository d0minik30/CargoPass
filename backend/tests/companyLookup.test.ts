/**
 * tests/companyLookup.test.ts
 *
 * Proves: ANAF's register answer becomes found / inactive / not found; ANAF down or an odd
 * answer is "unavailable", never a refusal; answers are cached; the Review check shows it on
 * the carrier CUI and an unknown CUI blocks approval. A fake fetch stands in for ANAF.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAnafCompanyLookup, type CompanyLookup } from "../src/modules/companies/companyLookup";
import { carrierLookupCheck } from "../src/modules/shipments/runChecks";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { demoShipments } from "../src/db/demoShipments";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const found = (cui: number, denumire: string, stare_inactiv = { statusInactivi: false, dataRadiere: "" }) =>
  ({ cod: 200, message: "SUCCESS", found: [{ date_generale: { cui, denumire, adresa: "x" }, stare_inactiv }], notFound: [] });

function fakeAnaf(answer: unknown, status = 200) {
  const calls: unknown[] = [];
  const fetchFn = (async (_url: string, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify(answer), { status });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

describe("ANAF company lookup", () => {
  it("reads found, inactive and not found", async () => {
    expect(await createAnafCompanyLookup(fakeAnaf(found(14399840, "TRANSCARPAT SRL")).fetchFn)("RO14399840"))
      .toEqual({ kind: "found", name: "TRANSCARPAT SRL", active: true });
    expect(await createAnafCompanyLookup(fakeAnaf(found(14399840, "X SRL", { statusInactivi: true, dataRadiere: "" })).fetchFn)("14399840"))
      .toMatchObject({ kind: "found", active: false });
    expect(await createAnafCompanyLookup(fakeAnaf(found(14399840, "X SRL", { statusInactivi: false, dataRadiere: "2024-01-05" })).fetchFn)("14399840"))
      .toMatchObject({ kind: "found", active: false });
    expect(await createAnafCompanyLookup(fakeAnaf({ cod: 200, found: [], notFound: [14399840] }).fetchFn)("14399840")).toEqual({ kind: "not_found" });
  });

  it("ANAF down, an HTTP error or an odd answer is unavailable", async () => {
    const down = (async () => { throw new Error("ECONNREFUSED"); }) as unknown as typeof fetch;
    expect(await createAnafCompanyLookup(down)("14399840")).toEqual({ kind: "unavailable" });
    expect(await createAnafCompanyLookup(fakeAnaf({}, 503).fetchFn)("14399840")).toEqual({ kind: "unavailable" });
    expect(await createAnafCompanyLookup(fakeAnaf({ found: "nope" }).fetchFn)("14399840")).toEqual({ kind: "unavailable" });
  });

  it("sends the CUI as a number with today's date, and caches the answer", async () => {
    const anaf = fakeAnaf(found(14399840, "TRANSCARPAT SRL"));
    const lookup = createAnafCompanyLookup(anaf.fetchFn, () => Date.parse("2026-12-05T10:00:00Z"));
    await lookup("14399840");
    await lookup("RO 14399840");
    expect(anaf.calls).toEqual([[{ cui: 14399840, data: "2026-12-05" }]]);
  });
});

describe("carrier CUI check", () => {
  const carrier = (code: string, name = "Transcarpat SRL"): Shipment => {
    const s = demoShipments().find((x) => x.id === "s-clean-1")!;
    s.transport = { ...s.transport, carrierCode: code, carrierName: name };
    return s;
  };
  const answer = (result: Awaited<ReturnType<CompanyLookup>>): CompanyLookup => async () => result;

  it("names the company, warns on another name, refuses unknown or inactive", async () => {
    expect(await carrierLookupCheck(answer({ kind: "found", name: "S.C. TRANSCARPAT S.R.L.", active: true }), carrier("14399840")))
      .toEqual({ field: "transport.carrierCode", level: "ok", message: "Registered at ANAF: S.C. TRANSCARPAT S.R.L." });
    expect((await carrierLookupCheck(answer({ kind: "found", name: "ALTCEVA SRL", active: true }), carrier("14399840")))?.level).toBe("warning");
    expect((await carrierLookupCheck(answer({ kind: "found", name: "TRANSCARPAT SRL", active: false }), carrier("14399840")))?.level).toBe("error");
    expect(await carrierLookupCheck(answer({ kind: "not_found" }), carrier("14399840")))
      .toEqual({ field: "transport.carrierCode", level: "error", message: "No company with this CUI in ANAF's register" });
    expect((await carrierLookupCheck(answer({ kind: "unavailable" }), carrier("14399840")))?.level).toBe("warning");
  });

  it("skips ANAF's test CUIs, bad check digits and lookups switched off", async () => {
    const never: CompanyLookup = async () => { throw new Error("must not be called"); };
    expect(await carrierLookupCheck(never, carrier("90000669"))).toBeNull();
    expect(await carrierLookupCheck(never, carrier("14399841"))).toBeNull(); // fieldChecks reports the check digit
    expect(await carrierLookupCheck(answer({ kind: "off" }), carrier("14399840"))).toBeNull();
  });
});

describe("on the Review screen", () => {
  let server: TestServer;
  let operator: Session;
  beforeAll(async () => {
    server = await createTestServer();
    operator = await server.login(USER_A);
  });
  afterAll(async () => {
    await server.close();
  });

  it("a CUI unknown to ANAF is an error and blocks approval", async () => {
    server.ctx.companies = async () => ({ kind: "not_found" });
    const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
      server.app.inject({ method, url, headers: operator.auth, ...(payload ? { payload } : {}) });
    const s = (await call("GET", "/shipments/s-clean-1")).json<Shipment>();
    const edited = (await call("PATCH", "/shipments/s-clean-1", { transport: { ...s.transport, carrierCode: "14399840" } })).json<Shipment>();
    expect(edited.checks).toContainEqual({ field: "transport.carrierCode", level: "error", message: "No company with this CUI in ANAF's register" });
    expect((await call("POST", "/shipments/s-clean-1/approve")).statusCode).toBe(409);
  });
});
