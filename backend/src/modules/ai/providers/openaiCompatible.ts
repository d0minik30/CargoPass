/**
 * modules/ai/providers/openaiCompatible.ts
 *
 * What: calls any server that speaks the OpenAI /chat/completions API:
 *       LM Studio (http://localhost:1234/v1), Ollama (http://localhost:11434/v1),
 *       the llama.cpp server (http://localhost:8080/v1) or OpenRouter.
 *       This is the DEFAULT provider: a local LFM3 model on the developer's PC.
 * Why:  plain `fetch`, no SDK, so nothing new to install and every byte that
 *       leaves the server is visible in this file.
 */
import type { AiConfig } from "../../../config/env";
import { AppError } from "../../../middleware/errors";
import type { ModelRequest } from "../modelCall";

type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

/** Builds the JSON body. `withSchema: false` is the fallback for servers without json_schema support. */
export function buildChatBody(config: AiConfig, request: ModelRequest, withSchema: boolean): Record<string, unknown> {
  const userContent: string | ContentPart[] = request.image
    ? [
        { type: "text", text: request.user },
        { type: "image_url", image_url: { url: `data:${request.image.mediaType};base64,${request.image.base64}` } },
      ]
    : request.user;

  return {
    model: config.model,
    messages: [
      { role: "system", content: request.system },
      { role: "user", content: userContent },
    ],
    max_tokens: Math.max(config.maxTokens, request.minMaxTokens ?? 0),
    temperature: config.temperature,
    stream: false,
    ...(withSchema && request.jsonSchema
      ? {
          response_format: {
            type: "json_schema",
            json_schema: { name: request.jsonSchema.name, schema: request.jsonSchema.schema, strict: true },
          },
        }
      : {}),
  };
}

/** Bearer header only when AI_API_KEY is set (local servers need none). */
export function authHeaders(config: AiConfig): Record<string, string> {
  return config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {};
}

const unavailable = (cause?: unknown): AppError =>
  new AppError(502, "AI_UNAVAILABLE", "The AI service is not available right now.", undefined, cause);

/** Maps an HTTP status from the model server to a safe AppError. */
function errorForStatus(status: number, detail: string): AppError {
  const cause = new Error(`Model server answered HTTP ${status}: ${detail.slice(0, 300)}`);
  if (status === 429) return new AppError(503, "AI_BUSY", "The AI service is busy. Please try again in a moment.", undefined, cause);
  return unavailable(cause);
}

interface ChatResponse {
  choices?: Array<{ finish_reason?: string; message?: { content?: string | Array<{ type?: string; text?: string }> | null } }>;
}

/** Joins the answer text (some servers return content as parts). */
function answerText(body: ChatResponse): string {
  const choice = body.choices?.[0];
  if (choice?.finish_reason === "content_filter") {
    throw new AppError(502, "AI_REFUSED", "The AI declined this request.");
  }
  const content = choice?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => part.text ?? "").join("");
  throw unavailable(new Error("Model server answer has no message content."));
}

export function createOpenAiCompatibleCall(config: AiConfig): (request: ModelRequest) => Promise<string> {
  const post = async (request: ModelRequest, withSchema: boolean): Promise<Response> => {
    try {
      return await fetch(`${config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders(config) },
        body: JSON.stringify(buildChatBody(config, request, withSchema)),
        // Do not let a slow model hang a request forever.
        signal: AbortSignal.timeout(config.timeoutMs),
      });
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new AppError(504, "AI_TIMEOUT", "The AI took too long to answer. Please try again.", undefined, error);
      }
      // Connection refused etc.: the model server is not running.
      throw unavailable(error);
    }
  };

  return async (request) => {
    let response = await post(request, true);

    // Some servers (older llama.cpp, some Ollama models) reject json_schema
    // with HTTP 400. Retry ONCE without it; the prompt and our parser still
    // ask for and check JSON.
    if (response.status === 400 && request.jsonSchema) {
      await response.body?.cancel();
      response = await post(request, false);
    }

    if (!response.ok) throw errorForStatus(response.status, await response.text().catch(() => ""));

    let body: ChatResponse;
    try {
      body = (await response.json()) as ChatResponse;
    } catch (error) {
      throw unavailable(error);
    }
    return answerText(body);
  };
}

/** GET {AI_BASE_URL}/models with a 3 s timeout: is the model server up? */
export async function isOpenAiCompatibleReachable(config: AiConfig): Promise<boolean> {
  try {
    const response = await fetch(`${config.baseUrl}/models`, { headers: authHeaders(config), signal: AbortSignal.timeout(3000) });
    await response.body?.cancel();
    return response.ok;
  } catch {
    return false;
  }
}
