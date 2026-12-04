/**
 * services/agent.ts
 *
 * What: start an agent run and approve/reject the actions it queued.
 * Why:  the backend never saves agent work on its own; the approval screen
 *       calls `decideAction` for each pending action.
 */
import { apiRequest } from "./apiClient";

const AGENT_TIMEOUT_MS = 180_000;

export interface AgentStep {
  tool?: string;
  args?: unknown;
  reason?: string;
  observation: unknown;
}

export interface PendingAction {
  id: string;
  tool: string;
  args: unknown;
  reason: string;
}

export interface AgentRun {
  runId: string;
  status: "done" | "needs_approval" | "step_limit";
  summary: string;
  steps: AgentStep[];
  pending: PendingAction[];
  provider: string;
  model: string;
}

export function runAgent(goal: string, document: { documentText?: string; imageBase64?: string } = {}): Promise<AgentRun> {
  return apiRequest<AgentRun>("POST", "/agent/run", { body: { goal, ...document }, timeoutMs: AGENT_TIMEOUT_MS });
}

export function decideAction(runId: string, actionId: string, decision: "approve" | "reject"): Promise<{ actionId: string; status: string; result?: unknown }> {
  return apiRequest("POST", `/agent/runs/${runId}/actions/${actionId}`, { body: { decision } });
}
