/**
 * modules/ai/runner.ts
 *
 * What: runs one AI task end to end:
 *       validate input -> optional redaction -> build messages -> call the
 *       provider -> parse JSON robustly -> validate output -> retry once.
 * Why:  "FAIL SAFELY". The model's answer is UNTRUSTED input. If it is
 *       broken or has the wrong shape we retry exactly once; if it is still
 *       wrong the caller gets 502 AI_OUTPUT_INVALID, never half-valid data.
 *
 * Logging: provider, model, task id, duration and attempt count only.
 * User text and images are NEVER logged.
 */
import type { FastifyBaseLogger } from "fastify";
import { AppError, parseInput } from "../../middleware/errors";
import { redactSensitiveData } from "../../security/redaction";
import { toModelImage } from "./image";
import type { AiProvider, ModelRequest } from "./modelCall";
import { extractJsonObject } from "./parseJson";
import type { AnyAiTask } from "./tasks/types";
import { wrapUntrusted } from "./untrusted";

const MAX_ATTEMPTS = 2; // first try + one retry

export type RunnerLog = Pick<FastifyBaseLogger, "info" | "warn">;

export interface TaskResult {
  output: unknown;
  durationMs: number;
  attempts: number;
}

/** Validates the input and builds what the provider receives. */
export function buildModelRequest(task: AnyAiTask, rawInput: unknown): { input: unknown; request: ModelRequest } {
  const input: unknown = parseInput(task.inputSchema, rawInput);
  const imageBase64 = (input as { imageBase64?: unknown }).imageBase64;
  const image = task.acceptsImage && typeof imageBase64 === "string" ? toModelImage(imageBase64) : undefined;

  const rawText = task.userText(input);
  const text = task.redactInput ? redactSensitiveData(rawText).text : rawText;
  const wrapped = wrapUntrusted(text, "input");

  return {
    input,
    request: {
      system: task.systemPrompt(input, wrapped.tag),
      user: wrapped.block,
      ...(image ? { image } : {}),
      jsonSchema: { name: task.id, schema: task.outputJsonSchema(input) },
      ...(task.minMaxTokens ? { minMaxTokens: task.minMaxTokens } : {}),
      taskId: task.id,
      input,
    },
  };
}

export async function runTask(provider: AiProvider, task: AnyAiTask, rawInput: unknown, log: RunnerLog): Promise<TaskResult> {
  const { input, request } = buildModelRequest(task, rawInput);
  const outputSchema = task.outputSchema(input);
  const started = Date.now();
  const meta = { provider: provider.name, model: provider.model, task: task.id };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let raw: string;
    try {
      raw = await provider.call(request);
    } catch (error) {
      log.warn({ ...meta, attempt, durationMs: Date.now() - started, code: error instanceof AppError ? error.code : "ERROR" }, "AI call failed");
      throw error;
    }
    const parsed = outputSchema.safeParse(extractJsonObject(raw));
    if (parsed.success) {
      const durationMs = Date.now() - started;
      log.info({ ...meta, attempts: attempt, durationMs }, "AI task done");
      return { output: parsed.data, durationMs, attempts: attempt };
    }
  }

  log.warn({ ...meta, attempts: MAX_ATTEMPTS, durationMs: Date.now() - started }, "AI output invalid");
  throw new AppError(502, "AI_OUTPUT_INVALID", "The AI did not return a valid result. Please try again.");
}
