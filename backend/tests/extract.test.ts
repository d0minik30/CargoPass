/**
 * tests/extract.test.ts
 *
 * Proves: POST /shipments/:id/extract fills a draft from its photos and moves it to review with
 * the demo's planted problems; it needs a photo and a draft/review status; with an AI task
 * registered, the task's reading is used and a reading off the contract is refused.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { extractShipment } from "../src/modules/shipments/extract";
import { READ_TASK_ID } from "../src/modules/shipments/extraction";
import { createTestAi, testReading } from "./mockAi";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { defineTask } from "../src/modules/ai/tasks/types";
import type { AuthUser } from "../src/middleware/authGuard";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const log = { info: () => {}, warn: () => {} };

let server: TestServer;
let operator: Session;

beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const post = (url: string, payload?: object) =>
  server.app.inject({ method: "POST", url, headers: operator.auth, ...(payload ? { payload } : {}) });

async function draftWithPhotos(...kinds: string[]): Promise<Shipment> {
  let s = (await post("/shipments")).json<Shipment>();
  for (const kind of kinds) s = (await post(`/shipments/${s.id}/documents`, { kind, imageBase64: PNG })).json<Shipment>();
  return s;
}

/** The server's context with an AI that answers `answer()` to every call. */
const withAnswer = (answer: () => unknown) => ({ ...server.ctx, ai: createTestAi(() => answer()) });
const fakeTask = () =>
  defineTask({
    id: READ_TASK_ID, description: "test", acceptsImage: true, redactInput: false,
    inputSchema: z.object({ kind: z.string(), imageBase64: z.string() }).strict(),
    userText: (input) => input.kind, systemPrompt: () => "read",
    outputSchema: () => z.unknown(), outputJsonSchema: () => ({}),
  });

describe("POST /shipments/:id/extract", () => {
  it("fills a draft from its invoice and CMR photos and moves it to review", async () => {
    const { id } = await draftWithPhotos("invoice", "cmr");
    const response = await post(`/shipments/${id}/extract`);
    expect(response.statusCode).toBe(200);
    const s = response.json<Shipment>();
    expect(s.status).toBe("needs_review");
    expect(s.partner.name).toBe("Fliesen Weber GmbH");
    expect(s.goods).toHaveLength(2);
    const errors = s.checks.filter((c) => c.level === "error").map((c) => c.field);
    // The CMR's "HU ABC 123" is stored as "HUABC123", so the plate is no longer an error.
    expect(errors).toEqual(expect.arrayContaining(["goods.1.ncCode"]));
    expect(errors).not.toContain("transport.plate");
    expect(s.checks).toContainEqual({ field: "goods", level: "warning", message: "Gross weight 1240 kg differs from CMR 1180 kg" });
    expect(s.audit.at(-1)?.what).toBe("Fields read from 2 documents (AI: test-model)");

    // Reading again does not pile up the same warning.
    const again = (await post(`/shipments/${id}/extract`)).json<Shipment>();
    // (the weight warning and the "names in Romanian" note)
    expect(again.checks.filter((c) => c.field === "goods")).toHaveLength(2);
  });

  it("needs a photo, a draft or review status, and a login", async () => {
    const empty = (await post("/shipments")).json<Shipment>();
    expect((await post(`/shipments/${empty.id}/extract`)).json<{ error: { code: string } }>().error.code).toBe("NO_PHOTOS");
    expect((await post("/shipments/s-expiring/extract")).statusCode).toBe(409); // declared
    expect((await post("/shipments/nope/extract")).statusCode).toBe(404);
    expect((await server.app.inject({ method: "POST", url: `/shipments/${empty.id}/extract` })).statusCode).toBe(401);
  });

  it("uses whatever the AI task reads", async () => {
    const { id } = await draftWithPhotos("cmr");
    const reading = { ...testReading("cmr", "2026-12-05"), deliveryAddress: "Str. Mare 1, Arad" };
    const s = await extractShipment(withAnswer(() => reading), operator.user as AuthUser, id, log, fakeTask());
    expect(s.route.endAddress).toBe("Str. Mare 1, Arad");
    expect(s.audit.at(-1)?.what).toBe("Fields read from 1 document (AI: test-model)");
  });

  it("refuses a reading that is not the contract (502) and changes nothing", async () => {
    const { id } = await draftWithPhotos("invoice");
    await expect(extractShipment(withAnswer(() => ({ total: 5 })), operator.user as AuthUser, id, log, fakeTask())).rejects.toMatchObject({ code: "AI_OUTPUT_INVALID" });
    const s = (await server.app.inject({ method: "GET", url: `/shipments/${id}`, headers: operator.auth })).json<Shipment>();
    expect(s.status).toBe("draft");
  });
});
