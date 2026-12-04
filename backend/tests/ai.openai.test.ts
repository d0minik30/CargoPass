/**
 * tests/ai.openai.test.ts
 * Proves the openai-compatible provider against a tiny local HTTP server
 * started in the test (random port, no real model, no internet):
 * request shape, Bearer only when AI_API_KEY is set, image content part,
 * the 400 -> retry without response_format path, error mapping, health.
 */
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAiProvider } from "../src/modules/ai/providers";
import { buildModelRequest } from "../src/modules/ai/runner";
import { getTask } from "../src/modules/ai/tasks";
import { testConfig } from "./helpers";

/** 1x1 transparent PNG. */
const PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

interface Seen {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: Record<string, any>;
}

let server: Server;
let baseUrl: string;
let seen: Seen[] = [];
/** Decides the answer for each chat request. Tests replace it. */
let reply: (body: Record<string, any>) => { status: number; json: unknown };

const chatAnswer = (content: string) => ({ status: 200, json: { choices: [{ finish_reason: "stop", message: { content } }] } });

beforeAll(async () => {
  server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", () => {
      const body = raw ? (JSON.parse(raw) as Record<string, any>) : {};
      seen.push({ method: request.method!, url: request.url!, headers: request.headers, body });
      const answer = request.url === "/v1/models" ? { status: 200, json: { data: [{ id: "lfm3-test" }] } } : reply(body);
      response.writeHead(answer.status, { "content-type": "application/json" }).end(JSON.stringify(answer.json));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  seen = [];
  reply = () => chatAnswer('{"label":"bug","confidence":0.9,"reason":"x"}');
});

const provider = (env: Record<string, string> = {}) =>
  createAiProvider(testConfig({ AI_PROVIDER: "openai-compatible", AI_MODEL: "lfm3-test", AI_BASE_URL: baseUrl, ...env }).ai);
const classifyRequest = () => buildModelRequest(getTask("classify"), { text: "It crashes", labels: ["bug", "question"] }).request;

describe("openai-compatible provider", () => {
  it("posts a chat completion with model, messages and a strict json_schema", async () => {
    const answer = await provider().call(classifyRequest());
    expect(answer).toContain('"bug"');
    const request = seen[0]!;
    expect(request.method).toBe("POST");
    expect(request.url).toBe("/v1/chat/completions");
    expect(request.body.model).toBe("lfm3-test");
    expect(request.body.messages.map((message: { role: string }) => message.role)).toEqual(["system", "user"]);
    expect(request.body.max_tokens).toBe(1024);
    expect(request.body.temperature).toBe(0.2);
    expect(request.body.response_format).toMatchObject({ type: "json_schema", json_schema: { name: "classify", strict: true } });
  });

  it("sends Authorization only when AI_API_KEY is set", async () => {
    await provider().call(classifyRequest());
    expect(seen[0]!.headers.authorization).toBeUndefined();
    await provider({ AI_API_KEY: "test-key-123" }).call(classifyRequest());
    expect(seen[1]!.headers.authorization).toBe("Bearer test-key-123");
  });

  it("sends an image as an OpenAI image_url content part with a data: URL", async () => {
    reply = () => chatAnswer('{"name":"Ana"}');
    const { request } = buildModelRequest(getTask("extract"), { text: "Who is this?", fields: ["name"], imageBase64: PNG_BASE64 });
    await provider().call(request);
    const content = seen[0]!.body.messages[1].content as Array<{ type: string; image_url?: { url: string } }>;
    expect(content[0]!.type).toBe("text");
    expect(content[1]).toEqual({ type: "image_url", image_url: { url: `data:image/png;base64,${PNG_BASE64}` } });
  });

  it("retries once WITHOUT response_format when the server answers 400", async () => {
    reply = (body) =>
      body.response_format ? { status: 400, json: { error: "response_format not supported" } } : chatAnswer('{"label":"bug","confidence":1,"reason":"x"}');
    const answer = await provider().call(classifyRequest());
    expect(answer).toContain("bug");
    expect(seen).toHaveLength(2);
    expect(seen[0]!.body.response_format).toBeDefined();
    expect(seen[1]!.body.response_format).toBeUndefined();
  });

  it("maps server errors and an unreachable server to safe AppErrors", async () => {
    reply = () => ({ status: 500, json: { error: "boom" } });
    await expect(provider().call(classifyRequest())).rejects.toMatchObject({ statusCode: 502, code: "AI_UNAVAILABLE" });
    reply = () => ({ status: 429, json: {} });
    await expect(provider().call(classifyRequest())).rejects.toMatchObject({ statusCode: 503, code: "AI_BUSY" });
    const offline = provider({ AI_BASE_URL: "http://127.0.0.1:1/v1" });
    await expect(offline.call(classifyRequest())).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
  });

  it("health check: GET /models reachable, closed port unreachable", async () => {
    expect(await provider().isReachable()).toBe(true);
    expect(seen.at(-1)!.url).toBe("/v1/models");
    expect(await provider({ AI_BASE_URL: "http://127.0.0.1:1/v1" }).isReachable()).toBe(false);
  });
});
