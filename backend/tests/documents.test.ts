/**
 * tests/documents.test.ts
 *
 * Proves: a document photo is stored and served back unchanged to operators only; a file
 * that is not an image is refused before anything is stored; photos bigger than the
 * global body limit are accepted here (up to AI_MAX_BODY_BYTES); a wrong page can be removed,
 *         with its stored file, before the shipment is sent.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Shipment } from "../src/modules/shipments/shipments.types";
import { USER_A, createTestServer, type Session, type TestServer } from "./helpers";

const PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

let server: TestServer;
let operator: Session;

beforeAll(async () => {
  server = await createTestServer();
  operator = await server.login(USER_A);
});
afterAll(async () => {
  await server.close();
});

const upload = (id: string, payload: object) =>
  server.app.inject({ method: "POST", url: `/shipments/${id}/documents`, headers: operator.auth, payload });

describe("document photos", () => {
  it("stores the photo and serves it back to operators", async () => {
    const s = (await upload("s-demo", { kind: "invoice", imageBase64: `data:image/png;base64,${PNG_BASE64}` })).json<Shipment>();
    const doc = s.documents.at(-1)!;
    expect(doc.uri).toBe(`/shipments/s-demo/documents/${doc.id}/image`);
    expect(s.audit.at(-1)?.what).toBe("Document added (invoice, photo)");

    const image = await server.app.inject({ method: "GET", url: doc.uri, headers: operator.auth });
    expect(image.statusCode).toBe(200);
    expect(image.headers["content-type"]).toBe("image/png");
    expect(image.rawPayload.equals(Buffer.from(PNG_BASE64, "base64"))).toBe(true);

    expect((await server.app.inject({ method: "GET", url: doc.uri })).statusCode).toBe(401);
    // The same document id under another shipment does not exist.
    expect((await server.app.inject({ method: "GET", url: `/shipments/s-clean-1/documents/${doc.id}/image`, headers: operator.auth })).statusCode).toBe(404);
  });

  it("the seeded demo shipment has its invoice and CMR photos", async () => {
    const s = (await server.app.inject({ method: "GET", url: "/shipments/s-demo", headers: operator.auth })).json<Shipment>();
    for (const doc of s.documents.slice(0, 2)) {
      expect(doc.uri).toBe(`/shipments/s-demo/documents/${doc.id}/image`);
      const image = await server.app.inject({ method: "GET", url: doc.uri, headers: operator.auth });
      expect(image.statusCode).toBe(200);
      expect(image.headers["content-type"]).toBe("image/png");
    }
  });

  it("refuses a file that is not an image, and stores nothing", async () => {
    const before = (await server.app.inject({ method: "GET", url: "/shipments/s-demo", headers: operator.auth })).json<Shipment>();
    const response = await upload("s-demo", { kind: "cmr", imageBase64: Buffer.from("%PDF-1.7 not an image at all").toString("base64") });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("UNSUPPORTED_IMAGE");
    const after = (await server.app.inject({ method: "GET", url: "/shipments/s-demo", headers: operator.auth })).json<Shipment>();
    expect(after.documents).toHaveLength(before.documents.length);
  });

  it("needs exactly one of imageBase64 and uri", async () => {
    expect((await upload("s-demo", { kind: "cmr" })).statusCode).toBe(400);
    expect((await upload("s-demo", { kind: "cmr", uri: "x", imageBase64: PNG_BASE64 })).statusCode).toBe(400);
  });

  it("takes a photo bigger than the global body limit", async () => {
    const big = PNG_BASE64 + "A".repeat(100_000); // ~100 KB: above BODY_LIMIT_BYTES (64 KB)
    expect((await upload("s-demo", { kind: "cmr", imageBase64: big })).statusCode).toBe(200);
  });
});

describe("removing a document", () => {
  const remove = (id: string, documentId: string, auth = operator.auth) =>
    server.app.inject({ method: "DELETE", url: `/shipments/${id}/documents/${documentId}`, headers: auth });

  it("removes the document and its stored file", async () => {
    const doc = (await upload("s-demo", { kind: "aviz", imageBase64: PNG_BASE64 })).json<Shipment>().documents.at(-1)!;
    const response = await remove("s-demo", doc.id);
    expect(response.statusCode).toBe(200);
    const s = response.json<Shipment>();
    expect(s.documents.map((d) => d.id)).not.toContain(doc.id);
    expect(s.audit.at(-1)?.what).toBe("Document removed (aviz)");
    expect((await server.app.inject({ method: "GET", url: doc.uri, headers: operator.auth })).statusCode).toBe(404);
    expect((await remove("s-demo", doc.id)).statusCode).toBe(404); // already gone
  });

  it("refuses a sent shipment, an unknown id and a caller with no login", async () => {
    const wrong = await remove("s-expiring", "any-doc");
    expect(wrong.statusCode).toBe(409);
    expect(wrong.json().error.code).toBe("WRONG_STATUS");
    expect((await remove("s-nope", "any-doc")).statusCode).toBe(404);
    expect((await remove("s-demo", "not-a-document")).statusCode).toBe(404);
    expect((await server.app.inject({ method: "DELETE", url: "/shipments/s-demo/documents/x" })).statusCode).toBe(401);
  });
});
