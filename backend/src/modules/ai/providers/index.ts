/**
 * modules/ai/providers/index.ts
 *
 * What: picks the AI provider from AI_PROVIDER.
 * Why:  one switch, used once in server.ts. config/env.ts already refused
 *       to start when the chosen provider is missing a setting.
 */
import type { AiConfig } from "../../../config/env";
import type { AiProvider } from "../modelCall";
import { createAnthropicProvider } from "./anthropic";
import { createMockProvider } from "./mock";
import { createOpenAiCompatibleCall, isOpenAiCompatibleReachable } from "./openaiCompatible";

export function createAiProvider(config: AiConfig): AiProvider {
  switch (config.provider) {
    case "openai-compatible":
      return {
        name: "openai-compatible",
        model: config.model,
        call: createOpenAiCompatibleCall(config),
        isReachable: () => isOpenAiCompatibleReachable(config),
      };
    case "anthropic":
      return createAnthropicProvider(config);
    case "mock":
      return createMockProvider();
  }
}
