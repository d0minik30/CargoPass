/**
 * modules/ai/tasks/types.ts
 *
 * What: what an AI task is. One file per task in this folder.
 * Why:  on theme day, adding an AI feature = adding one task file and one
 *       line in tasks/index.ts. The runner does the rest (validation,
 *       redaction, delimiters, provider call, JSON parsing, retry).
 *
 * The output schemas are FUNCTIONS of the input, because many useful tasks
 * depend on the request: "extract these fields", "pick one of these labels".
 * A task with a fixed output simply ignores the input.
 */
import type { ZodType } from "zod";

export interface AiTask<I, O> {
  /** Stable id used in POST /ai/run, e.g. "classify". Lowercase, no spaces. */
  id: string;
  /** One sentence shown in GET /ai/tasks. */
  description: string;
  /** Validates the request's `input`. Use `.strict()`. */
  inputSchema: ZodType<I>;
  /**
   * Our instructions. Keep them SHORT, explicit and with one example: small
   * 2B models follow that far better than long prompts. `dataTag` is the
   * random delimiter around the user text (see untrusted.ts).
   */
  systemPrompt: (input: I, dataTag: string) => string;
  /** The untrusted user text that goes inside the delimiter tags. */
  userText: (input: I) => string;
  /** Validates the model's answer. Use `.strict()`. */
  outputSchema: (input: I) => ZodType<O>;
  /** The same shape as a plain JSON Schema, sent to the model as structured output. */
  outputJsonSchema: (input: I) => Record<string, unknown>;
  /** True when the input may carry `imageBase64` (needs a vision model). */
  acceptsImage: boolean;
  /** Answers longer than AI_MAX_TOKENS allows (e.g. an invoice with many lines): at least this many. */
  minMaxTokens?: number;
  /** Remove emails, phone numbers, keys, ... from the user text before the call. */
  redactInput: boolean;
  /** Deterministic offline answer for AI_PROVIDER=mock. Must pass outputSchema. */
  mock: (input: I) => O;
}

/** A task of any input/output type, as stored in the registry. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAiTask = AiTask<any, any>;

/** Identity helper that keeps the input/output types checked inside a task file. */
export function defineTask<I, O>(task: AiTask<I, O>): AiTask<I, O> {
  return task;
}

/** Optional image field shared by tasks with `acceptsImage: true`. */
export interface WithImage {
  imageBase64?: string;
}
