/**
 * services/ai.ts
 *
 * What: `runAi(task, input)`, the ONE function screens use for AI, plus
 *       helpers for the task list and the provider health.
 * Why:  screens never know WHERE the model runs. Today every call goes to
 *       the backend (POST /ai/run), which talks to a local LFM3 model,
 *       Claude or the mock.
 *
 * LATER - on-device AI: an `onDeviceAiBackend` can implement the same
 * `AiBackend` interface by running the same LFM3 GGUF file on the phone
 * with llama.rn (needs an EAS development build). Swap `activeBackend`
 * below and no screen changes. llama.rn is deliberately NOT installed yet.
 */
import type { AiHealth, AiProviderName, AiTaskInfo, AiRunResult } from "../types";
import { apiRequest } from "./apiClient";

/** Local models can be slow, especially on the first call while loading. */
const AI_TIMEOUT_MS = 120_000;

export interface AiRunOutcome<T> {
  output: T;
  provider: AiProviderName | "on-device";
  model: string;
  durationMs: number;
}

/** Anything that can run an AI task. */
export interface AiBackend {
  run<T>(task: string, input: unknown): Promise<AiRunOutcome<T>>;
}

/** Runs tasks on the backend. Validation and retries happen there. */
export const remoteAiBackend: AiBackend = {
  async run<T>(task: string, input: unknown): Promise<AiRunOutcome<T>> {
    const result = await apiRequest<AiRunResult<T>>("POST", "/ai/run", { body: { task, input }, timeoutMs: AI_TIMEOUT_MS });
    return { output: result.output, provider: result.provider, model: result.model, durationMs: result.durationMs };
  },
};

/** The backend in use. Replace with an on-device backend later. */
const activeBackend: AiBackend = remoteAiBackend;

/** Runs one AI task. `T` is the task's output shape. */
export function runAi<T>(task: string, input: unknown): Promise<AiRunOutcome<T>> {
  return activeBackend.run<T>(task, input);
}

export async function listAiTasks(): Promise<AiTaskInfo[]> {
  return (await apiRequest<{ tasks: AiTaskInfo[] }>("GET", "/ai/tasks")).tasks;
}

export function getAiHealth(): Promise<AiHealth> {
  return apiRequest<AiHealth>("GET", "/ai/health");
}
