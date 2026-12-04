/**
 * modules/ai/providers/mock.ts
 *
 * What: the AI_PROVIDER=mock provider. It answers with the task's own
 *       `mock(input)` value and never touches the network.
 * Why:  demos and tests must work offline, without a model or an API key.
 *       It returns a JSON STRING, exactly like a real model would, so its
 *       answer goes through the very same parsing and validation.
 */
import type { AiProvider, ModelCall } from "../modelCall";

export const mockModelCall: ModelCall = async (request) => JSON.stringify(request.mock());

export function createMockProvider(): AiProvider {
  return { name: "mock", model: "mock", call: mockModelCall, isReachable: async () => true };
}
