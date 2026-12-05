/**
 * tests/anaf.test.ts: the local ANAF e-Transport simulator (validator, UIT, client, routes).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAnafClient } from "../src/modules/anaf/anafClient";
import { createSimulatedAnafClient } from "../src/modules/anaf/simulatedAnafClient";
import { generateUit, isValidUit } from "../src/modules/anaf/uit";
import { validateDeclaration } from "../src/modules/anaf/validator";
import { createTestServer, testConfig, USER_A, USER_B, type Session, type TestServer } from "./helpers";

const ETR = join(__dirname, "../../docs/etransport");
const EXAMPLES = join(ETR, "anaf-reference/examples");
export const DEMO_XML = readFileSync(join(ETR, "demo-shipment/expected-declaration.xml"), "utf8");
/** Removes codTarifar from the second goods line only. */
export const NO_NC_LINE_2 = DEMO_XML.replace(' codTarifar="38245090"', "");
export const US_PARTNER = DEMO_XML.replace(/(<partenerComercial[^>]*codTara=")[A-Z]{2}"/, '$1US"');
export const SPACED_PLATE = DEMO_XML.replace('nrVehicul="CJ12ABC"', 'nrVehicul="CJ 12 ABC"');

describe("UIT", () => {
  it("accepts ANAF's example UIT and rejects a wrong check digit", () => {
    expect(isValidUit("6T1Q7E3U0R8T4R32")).toBe(true);
    expect(isValidUit("6T1Q7E3U0R8T4R33")).toBe(false);
    expect(isValidUit("6T1Q7E3U0R8T4R3")).toBe(false);
    expect(isValidUit("BT1Q7E3U0R8T4R32")).toBe(false); // B is not in ANAF's alphabet
  });

  it("generates valid UITs from ANAF's alphabet only", () => {
    for (let i = 0; i < 200; i++) {
      const uit = generateUit();
      expect(isValidUit(uit)).toBe(true);
      expect(uit).not.toMatch(/[BGIOSZ]/);
    }
  });
});

describe("validateDeclaration", () => {
  const officialFiles = readdirSync(EXAMPLES).filter((f) => f.endsWith(".xml"));

  it("has all 7 official ANAF examples", () => expect(officialFiles).toHaveLength(7));

  it.each(officialFiles)("passes XSD and Schematron: %s", async (file) => {
    const result = await validateDeclaration(readFileSync(join(EXAMPLES, file), "utf8"));
    expect(result.schemaErrors).toEqual([]);
    expect(result.ruleErrors).toEqual([]);
    expect(result.kind).not.toBeNull();
  });

  it("passes the demo shipment's expected declaration", async () => {
    expect(await validateDeclaration(DEMO_XML)).toEqual({ wellFormed: true, schemaErrors: [], ruleErrors: [], kind: "notificare" });
  });

  it("reports a plate with spaces as a schema error", async () => {
    const result = await validateDeclaration(SPACED_PLATE);
    expect(result.schemaErrors.join("\n")).toContain("CJ 12 ABC");
  });

  it("reports a missing NC code on line 2 as rule BR-206", async () => {
    const result = await validateDeclaration(NO_NC_LINE_2);
    expect(result.schemaErrors).toEqual([]);
    expect(result.ruleErrors.some((e) => e.startsWith("[BR-206]"))).toBe(true);
  });

  it("reports a non-EU partner on an intra-EU acquisition as rule BR-004", async () => {
    const result = await validateDeclaration(US_PARTNER);
    expect(result.ruleErrors.some((e) => e.startsWith("[BR-004]"))).toBe(true);
  });

  it("reports text that is not XML as not well-formed", async () => {
    const result = await validateDeclaration("hello");
    expect(result.wellFormed).toBe(false);
    expect(result.schemaErrors.length).toBeGreaterThan(0);
  });
});

const CIF = "90000650";
const CONFIRMARE = readFileSync(join(EXAMPLES, "aic_01_confirmare_v2.xml"), "utf8");

describe("simulated ANAF client", () => {
  let server: TestServer;
  let ownerA: string;
  let ownerB: string;
  let clock = 1_800_000_000_000;
  const client = () => createSimulatedAnafClient(server.ctx.db, { now: () => clock });

  beforeAll(async () => {
    server = await createTestServer();
    ownerA = (await server.login(USER_A)).user.id;
    ownerB = (await server.login(USER_B)).user.id;
  });
  afterAll(() => server.close());

  it("accepts a valid declaration: index + UIT, in prelucrare for 2 s, then ok", async () => {
    const up = await client().upload(DEMO_XML, CIF, ownerA);
    expect(up.ExecutionStatus).toBe(0);
    expect(up.index_incarcare).toBeGreaterThan(5_000_000_000);
    expect(isValidUit(up.UIT!)).toBe(true);
    expect(up.dateResponse).toMatch(/^\d{12}$/);

    clock += 500;
    expect((await client().status(up.index_incarcare!, ownerA))?.stare).toBe("in prelucrare");
    clock += 2000;
    const done = await client().status(up.index_incarcare!, ownerA);
    expect(done).toMatchObject({ stare: "ok", ExecutionStatus: 0 });
    expect(done?.errors).toBeUndefined();
  });

  it("schema error → index, no UIT, then 'XML cu erori nepreluat de sistem'", async () => {
    const up = await client().upload(SPACED_PLATE, CIF, ownerA);
    expect(up.ExecutionStatus).toBe(0);
    expect(up.UIT).toBeUndefined();
    clock += 2500;
    const st = await client().status(up.index_incarcare!, ownerA);
    expect(st?.stare).toBe("XML cu erori nepreluat de sistem");
    expect(st?.errors?.[0]?.errorMessage).toContain("CJ 12 ABC");
  });

  it("business-rule error → nok with the Schematron rule id and message", async () => {
    const up = await client().upload(US_PARTNER, CIF, ownerA);
    expect(up.UIT).toBeUndefined();
    clock += 2500;
    const st = await client().status(up.index_incarcare!, ownerA);
    expect(st?.stare).toBe("nok");
    expect(st?.errors?.some((e) => e.errorMessage.startsWith("[BR-004]"))).toBe(true);
  });

  it("rejects a body that is not XML with ExecutionStatus 1 and stores nothing", async () => {
    const before = (await client().list(60, CIF, ownerA)).mesaje.length;
    const up = await client().upload("hello", CIF, ownerA);
    expect(up.ExecutionStatus).toBe(1);
    expect(up.index_incarcare).toBeUndefined();
    expect(up.errors?.length).toBeGreaterThan(0);
    expect((await client().list(60, CIF, ownerA)).mesaje).toHaveLength(before);
  });

  it.each([
    ["an unbound namespace prefix", "<a:b/>"],
    ["a DOCTYPE with entities", '<!DOCTYPE x [<!ENTITY e "hi">]><x>&e;</x>'],
  ])("rejects %s with ExecutionStatus 1, so lista keeps working", async (_name, body) => {
    const up = await client().upload(body, CIF, ownerA);
    expect(up.ExecutionStatus).toBe(1);
    expect(up.index_incarcare).toBeUndefined();
    await expect(client().list(60, CIF, ownerA)).resolves.toMatchObject({ ExecutionStatus: 0 });
  });

  it("accepts a confirmare without issuing a new UIT", async () => {
    const up = await client().upload(CONFIRMARE, CIF, ownerA);
    expect(up.ExecutionStatus).toBe(0);
    expect(up.UIT).toBeUndefined();
    clock += 2500;
    expect((await client().status(up.index_incarcare!, ownerA))?.stare).toBe("ok");
  });

  it("lists the caller's declarations with summary fields", async () => {
    const list = await client().list(60, CIF, ownerA);
    expect(list.ExecutionStatus).toBe(0);
    const ok = list.mesaje.find((m) => m.stare === "OK" && m.uit);
    expect(ok).toMatchObject({ cod_decl: 90000650, tip_op: 10, nr_veh: "CJ12ABC", nr_linii: 2, pc_tara: "DE" });
    expect(list.mesaje.some((m) => m.stare === "ERR")).toBe(true);
  });

  it("never shows one user's uploads to another", async () => {
    const up = await client().upload(DEMO_XML, CIF, ownerA);
    expect(await client().status(up.index_incarcare!, ownerB)).toBeNull();
    expect((await client().list(60, CIF, ownerB)).mesaje).toEqual([]);
  });

  it("ANAF_MODE=real is not available without a certificate", () => {
    expect(() => createAnafClient(testConfig({ ANAF_MODE: "real" }), server.ctx.db)).toThrow(
      "not configured: needs a qualified certificate",
    );
  });
});

describe("ANAF simulator routes", () => {
  let server: TestServer;
  let a: Session;
  let b: Session;
  const xmlHeaders = (s: Session) => ({ ...s.auth, "content-type": "application/xml" });

  beforeAll(async () => {
    server = await createTestServer();
    a = await server.login(USER_A);
    b = await server.login(USER_B);
  });
  afterAll(() => server.close());

  it("requires login", async () => {
    const res = await server.app.inject({ method: "POST", url: `/anaf-sim/upload/ETRANSP/${CIF}/2`, payload: DEMO_XML, headers: { "content-type": "application/xml" } });
    expect(res.statusCode).toBe(401);
  });

  it("uploads XML, reports status, and hides it from other users", async () => {
    const up = await server.app.inject({ method: "POST", url: `/anaf-sim/upload/ETRANSP/${CIF}/2`, payload: DEMO_XML, headers: xmlHeaders(a) });
    expect(up.statusCode).toBe(200);
    const body = up.json<{ ExecutionStatus: number; index_incarcare: number; UIT: string }>();
    expect(body.ExecutionStatus).toBe(0);
    expect(isValidUit(body.UIT)).toBe(true);

    const st = await server.app.inject({ method: "GET", url: `/anaf-sim/stareMesaj/${body.index_incarcare}`, headers: a.auth });
    expect(st.json<{ stare: string }>().stare).toBe("in prelucrare");
    const other = await server.app.inject({ method: "GET", url: `/anaf-sim/stareMesaj/${body.index_incarcare}`, headers: b.auth });
    expect(other.statusCode).toBe(404);

    const list = await server.app.inject({ method: "GET", url: `/anaf-sim/lista/60/${CIF}`, headers: a.auth });
    expect(list.json<{ mesaje: unknown[] }>().mesaje).toHaveLength(1);
  });

  it("rejects a CIF with RO prefix or letters, and days outside 1-60", async () => {
    const up = await server.app.inject({ method: "POST", url: "/anaf-sim/upload/ETRANSP/RO90000650/2", payload: DEMO_XML, headers: xmlHeaders(a) });
    expect(up.statusCode).toBe(400);
    const list = await server.app.inject({ method: "GET", url: `/anaf-sim/lista/61/${CIF}`, headers: a.auth });
    expect(list.statusCode).toBe(400);
  });

  it("answers an empty body with ExecutionStatus 1, not a crash", async () => {
    const res = await server.app.inject({ method: "POST", url: `/anaf-sim/upload/ETRANSP/${CIF}/2`, payload: "", headers: xmlHeaders(a) });
    expect(res.statusCode).toBe(200);
    expect(res.json<{ ExecutionStatus: number }>().ExecutionStatus).toBe(1);
  });

  it("rate limits uploads per user (60 a minute)", async () => {
    const own = await createTestServer();
    const s = await own.login(USER_A);
    const codes: number[] = [];
    for (let i = 0; i < 61; i++) {
      const res = await own.app.inject({ method: "POST", url: `/anaf-sim/upload/ETRANSP/${CIF}/2`, payload: "", headers: xmlHeaders(s) });
      codes.push(res.statusCode);
    }
    await own.close();
    expect(codes.slice(0, 60).every((c) => c === 200)).toBe(true);
    expect(codes[60]).toBe(429);
  });

  it("takes a 4 MB XML on upload, refuses 6 MB, and keeps the small limit elsewhere", async () => {
    const pad = (mb: number) => DEMO_XML.replace("<eTransport", `<!--${"x".repeat(mb * 1024 * 1024)}-->\n<eTransport`);
    const big = await server.app.inject({ method: "POST", url: `/anaf-sim/upload/ETRANSP/${CIF}/2`, payload: pad(4), headers: xmlHeaders(a) });
    expect(big.statusCode).toBe(200);
    const huge = await server.app.inject({ method: "POST", url: `/anaf-sim/upload/ETRANSP/${CIF}/2`, payload: pad(6), headers: xmlHeaders(a) });
    expect(huge.statusCode).toBe(413);
    // Other routes: no XML parser at all, and JSON keeps the small default limit.
    const xmlElsewhere = await server.app.inject({ method: "PATCH", url: "/shipments/s-demo", payload: DEMO_XML, headers: xmlHeaders(a) });
    expect(xmlElsewhere.statusCode).toBe(415);
    const bigJson = await server.app.inject({ method: "PATCH", url: "/shipments/s-demo", payload: { route: { borderCrossing: 1, endAddress: "x".repeat(1024 * 1024) } }, headers: a.auth });
    expect(bigJson.statusCode).toBe(413);
  });
});
