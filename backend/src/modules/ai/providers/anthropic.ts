/**
 * modules/ai/providers/anthropic.ts
 *
 * What: the AI_PROVIDER=anthropic provider: Claude through the official
 *       Anthropic SDK. Images are sent as Anthropic image blocks.
 * Why:  kept tiny and separate so it is obvious what leaves the server:
 *       ONLY the system prompt and the user message the caller built.
 *
 * Security properties of this call:
 *   - No `tools` are passed, so the model can only answer with text. It
 *     cannot browse, run code or change any data.
 *   - When the request has a `jsonSchema`, `output_config.format` forces
 *     the answer into that shape (it is still validated afterwards).
 *   - The API key comes from the environment and never leaves the server
 *     (the mobile app has no AI key at all).
 */
import Anthropic from "@anthropic-ai/sdk";
import type { AiConfig } from "../../../config/env";
import { AppError } from "../../../middleware/errors";
import type { AiProvider, ModelCall } from "../modelCall";

/** Claude may reason before answering: never give it less room than this. */
const MIN_MAX_TOKENS = 8000;

function createClient(config: AiConfig): Anthropic {
  return new Anthropic({
    apiKey: config.anthropicApiKey,
    timeout: config.timeoutMs, // do not let a slow AI call hang a request forever
    maxRetries: 1,
  });
}

function createAnthropicCall(config: AiConfig, client: Anthropic): ModelCall {
  return async ({ system, user, image, jsonSchema, minMaxTokens }) => {
    let response;
    try {
      response = await client.beta.messages.create({
        model: config.model,
        max_tokens: Math.max(config.maxTokens, MIN_MAX_TOKENS, minMaxTokens ?? 0),
        system,
        messages: [
          {
            role: "user",
            content: image
              ? [
                  { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
                  { type: "text", text: user },
                ]
              : user,
          },
        ],
        // Short structured tasks: "low" effort keeps them fast and cheap.
        output_config: {
          effort: "low",
          ...(jsonSchema ? { format: { type: "json_schema" as const, schema: jsonSchema.schema } } : {}),
        },
        // The model's safety filters can occasionally decline a request.
        // With this option the API retries a declined request on a fallback
        // model inside the same call.
        // Set AI_REFUSAL_FALLBACK=false if your model does not support it.
        ...(config.refusalFallback
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      });
    } catch (error) {
      // Most specific error types first. The original error is attached as
      // `cause`, so the error handler writes it to the server log only.
      if (error instanceof Anthropic.AuthenticationError) {
        throw new AppError(502, "AI_UNAVAILABLE", "The AI service is not available right now.", undefined, error);
      }
      if (error instanceof Anthropic.RateLimitError) {
        throw new AppError(503, "AI_BUSY", "The AI service is busy. Please try again in a moment.", undefined, error);
      }
      if (error instanceof Anthropic.APIError) {
        throw new AppError(502, "AI_UNAVAILABLE", "The AI service is not available right now.", undefined, error);
      }
      throw error;
    }

    // The model may decline to answer. That is not an error to retry.
    if (response.stop_reason === "refusal") {
      throw new AppError(502, "AI_REFUSED", "The AI declined this request.");
    }

    // Join the text blocks. Other block types (hidden reasoning) are ignored.
    let text = "";
    for (const block of response.content) {
      if (block.type === "text") text += block.text;
    }
    return text;
  };
}

export function createAnthropicProvider(config: AiConfig): AiProvider {
  const client = createClient(config);
  return {
    name: "anthropic",
    model: config.model,
    call: createAnthropicCall(config, client),
    isReachable: async () => {
      try {
        await client.models.list({ limit: 1 }, { timeout: 3000, maxRetries: 0 });
        return true;
      } catch {
        return false;
      }
    },
  };
}
