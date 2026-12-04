/**
 * tests/ai.runner.test.ts
 * Proves the task runner with a FAKE provider (no model, no network):
 * valid JSON, JSON in ``` fences, extra text around JSON, retry once,
 * fail safely after two bad answers, redaction and delimiters.
 */
import { describe, expect, it } from "vitest";
import type { AiProvider, ModelRequest } from "../src/modules/ai/modelCall";
import { extractJsonObject } from "../src/modules/ai/parseJson";
import { buildModelRequest, runTask } from "../src/modules/ai/runner";
import { getTask } from "../src/modules/ai/tasks";

const silentLog = { info: () => undefined, warn: () => undefined } as never;
const classify = getTask("classify");
const input = { text: "The app crashes when I open it", labels: ["bug", "question"] };

/** A fake provider that answers with the given texts, one per call, and records requests. */
function scripted(...answers: string[]): AiProvider & { requests: ModelRequest[] } {
  const requests: ModelRequest[] = [];
  return {
    name: "openai-compatible",
    model: "fake",
    requests,
    isReachable: async () => true,
    call: async (request) => {
      requests.push(request);
      return answers[Math.min(requests.length - 1, answers.length - 1)]!;
    },
  };
}

const valid = '{"label":"bug","confidence":0.9,"reason":"It crashes."}';

describe("runTask", () => {
  it("returns valid JSON on the first attempt", async () => {
    const provider = scripted(valid);
    const result = await runTask(provider, classify, input, silentLog);
    expect(result.output).toEqual({ label: "bug", confidence: 0.9, reason: "It crashes." });
    expect(result.attempts).toBe(1);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("accepts JSON inside ``` fences", async () => {
    const result = await runTask(scripted("```json\n" + valid + "\n```"), classify, input, silentLog);
    expect(result.output).toMatchObject({ label: "bug" });
  });

  it("accepts extra text and <think> blocks around the JSON", async () => {
    const answer = `<think>maybe {question}?</think>Sure! Here it is: ${valid} Hope that helps.`;
    const result = await runTask(scripted(answer), classify, input, silentLog);
    expect(result.output).toMatchObject({ label: "bug" });
  });

  it("retries once after an invalid answer", async () => {
    const provider = scripted("I think it is a bug.", valid);
    const result = await runTask(provider, classify, input, silentLog);
    expect(result.attempts).toBe(2);
    expect(provider.requests).toHaveLength(2);
  });

  it("fails with 502 AI_OUTPUT_INVALID after two invalid answers", async () => {
    // Second answer is JSON but uses a label that was not offered.
    const provider = scripted("nope", '{"label":"feature","confidence":0.5,"reason":"x"}');
    await expect(runTask(provider, classify, input, silentLog)).rejects.toMatchObject({ statusCode: 502, code: "AI_OUTPUT_INVALID" });
    expect(provider.requests).toHaveLength(2);
  });

  it("rejects invalid input before calling the provider", async () => {
    const provider = scripted(valid);
    await expect(runTask(provider, classify, { text: "x", labels: ["only-one"] }, silentLog)).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDATION_ERROR",
    });
    expect(provider.requests).toHaveLength(0);
  });
});

describe("buildModelRequest", () => {
  it("wraps user text in random delimiters and sends the output JSON Schema", () => {
    const { request } = buildModelRequest(classify, input);
    const tag = /^<(input-[0-9a-f]{16})>/.exec(request.user)![1]!;
    expect(request.user).toContain(`</${tag}>`);
    expect(request.system).toContain(`<${tag}>`);
    expect(request.jsonSchema?.name).toBe("classify");
    expect(request.jsonSchema?.schema).toMatchObject({ required: ["label", "confidence", "reason"], additionalProperties: false });
  });

  it("redacts personal data when the task asks for it", () => {
    const { request } = buildModelRequest(classify, { text: "Mail ana@example.com about the crash", labels: ["bug", "question"] });
    expect(request.user).not.toContain("ana@example.com");
    expect(request.user).toContain("[REDACTED_EMAIL]");
  });

  it("refuses an image that is not a real picture", () => {
    expect(() => buildModelRequest(getTask("extract"), { fields: ["name"], imageBase64: Buffer.from("not an image at all").toString("base64") })).toThrow(
      /JPEG, PNG/,
    );
  });
});

describe("extractJsonObject", () => {
  it("handles braces inside strings and rejects non-objects", () => {
    expect(extractJsonObject('x {"a":"}{","b":1} y')).toEqual({ a: "}{", b: 1 });
    expect(extractJsonObject("[1,2]")).toBeUndefined();
    expect(extractJsonObject("no json here")).toBeUndefined();
  });
});
