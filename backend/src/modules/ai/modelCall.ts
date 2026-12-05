/**
 * modules/ai/modelCall.ts
 *
 * What: the one interface every AI provider (local model, Claude) has to
 *       implement.
 * Why:  the rest of the server never talks to a provider directly, so the
 *       provider is chosen once in server.ts (AI_PROVIDER) and tests can
 *       plug in a fake.
 */
import type { AiProviderName } from "../../config/env";

/** Image formats every provider accepts. */
export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

export interface ModelImage {
  /** Raw base64, without a `data:` prefix. */
  base64: string;
  mediaType: ImageMediaType;
}

/** Everything a provider receives for one call. */
export interface ModelRequest {
  /** Our rules / instructions. Written by us, never by users. */
  system: string;
  /** The user message. Untrusted text is already wrapped (untrusted.ts). */
  user: string;
  /** Optional photo for vision models. */
  image?: ModelImage;
  /** JSON Schema the answer must follow (structured output), with a short name. */
  jsonSchema?: { name: string; schema: Record<string, unknown> };
  /** The task needs at least this many output tokens (AI_MAX_TOKENS may be lower). */
  minMaxTokens?: number;
  /** The task's id and its validated input (providers may ignore them; tests answer by them). */
  taskId: string;
  input: unknown;
}

/** Returns the model's raw text answer. Parsing and validation happen in runner.ts. */
export type ModelCall = (request: ModelRequest) => Promise<string>;

/** A configured provider: who it is, which model, how to call it. */
export interface AiProvider {
  name: AiProviderName;
  model: string;
  call: ModelCall;
  /** Quick reachability check for GET /ai/health. Never throws. */
  isReachable: () => Promise<boolean>;
}
