/**
 * modules/agent/agent.ts
 *
 * What: the agent loop. Each step the model returns ONE JSON decision:
 *       call a tool, or finish. Code checks the decision, runs read-only
 *       tools, queues tools that change data for human approval, and feeds
 *       the result back. At most MAX_STEPS steps.
 * Why:  a small local model is unreliable at long free-form plans, so it
 *       only ever picks the next step from a short, validated menu.
 *       Everything the model sends back is untrusted input.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { AppError } from "../../middleware/errors";
import type { ModelRequest } from "../ai/modelCall";
import { extractJsonObject } from "../ai/parseJson";
import { untrustedDataRule, wrapUntrusted } from "../ai/untrusted";
import { TOOLS, findTool, type ToolContext } from "./tools";

export const MAX_STEPS = 6;
const MAX_OBSERVATION_CHARS = 2_000;

export interface PendingAction {
  id: string;
  tool: string;
  args: unknown;
  reason: string;
}

export interface AgentStep {
  tool?: string;
  args?: unknown;
  reason?: string;
  /** What happened: the tool's result, "waiting for approval", or an error. */
  observation: unknown;
}

export interface AgentRunResult {
  status: "done" | "needs_approval" | "step_limit";
  summary: string;
  steps: AgentStep[];
  pending: PendingAction[];
}

const decisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("tool"), tool: z.string(), args: z.record(z.string(), z.unknown()), reason: z.string().max(500) }).strict(),
  z.object({ action: z.literal("finish"), summary: z.string().min(1).max(2000) }).strict(),
]);
type Decision = z.infer<typeof decisionSchema>;

const decisionJsonSchema = {
  type: "object",
  properties: {
    action: { type: "string", enum: ["tool", "finish"] },
    tool: { type: "string", enum: TOOLS.map((tool) => tool.name) },
    args: { type: "object" },
    reason: { type: "string" },
    summary: { type: "string" },
  },
  required: ["action"],
};

function systemPrompt(tag: string): string {
  const tools = TOOLS.map((tool) => `- ${tool.name}${tool.mutates ? " (needs approval)" : ""}: ${tool.description}`).join("\n");
  return [
    "You are a back-office assistant. Reach the goal in small steps, using only these tools:",
    tools,
    'Answer with ONE JSON object, nothing else. Either {"action":"tool","tool":"<name>","args":{...},"reason":"<short>"}',
    'or, when the goal is reached or nothing more can be done, {"action":"finish","summary":"<what was done and what waits for approval>"}.',
    "Never invent numbers: read them with extract_fields first. Never repeat a step that already succeeded.",
    untrustedDataRule(tag),
  ].join("\n");
}

/** Deterministic plan for AI_PROVIDER=mock, so the whole flow works offline and in tests. */
function mockDecision(stepIndex: number): Decision {
  if (stepIndex === 0) {
    return {
      action: "tool",
      tool: "split_cost",
      args: { total: 300, shares: [{ name: "Ap. 1", weight: 2 }, { name: "Ap. 2", weight: 1 }] },
      reason: "Split the invoice",
    };
  }
  if (stepIndex === 1) {
    return { action: "tool", tool: "create_record", args: { title: "Invoice split: 300", data: { total: 300 } }, reason: "Save the result" };
  }
  return { action: "finish", summary: "Split 300 between 2 apartments; the record waits for your approval." };
}

const clip = (value: unknown): unknown => {
  const json = JSON.stringify(value) ?? "null";
  return json.length <= MAX_OBSERVATION_CHARS ? value : `${json.slice(0, MAX_OBSERVATION_CHARS)}… (cut)`;
};

async function decide(tc: ToolContext, goal: string, steps: AgentStep[]): Promise<Decision> {
  const wrapped = wrapUntrusted(JSON.stringify({ goal, document: tc.document.text ?? null, stepsSoFar: steps }), "agent");
  const request: ModelRequest = {
    system: systemPrompt(wrapped.tag),
    user: wrapped.block,
    jsonSchema: { name: "agent_step", schema: decisionJsonSchema },
    mock: () => mockDecision(steps.length),
  };
  // Same rule as the task runner: one retry, then fail safely.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const parsed = decisionSchema.safeParse(extractJsonObject(await tc.ctx.ai.call(request)));
    if (parsed.success) return parsed.data;
  }
  throw new AppError(502, "AI_OUTPUT_INVALID", "The AI did not return a valid step. Please try again.");
}

export async function runAgent(tc: ToolContext, goal: string): Promise<AgentRunResult> {
  const steps: AgentStep[] = [];
  const pending: PendingAction[] = [];
  const started = Date.now();

  for (let index = 0; index < MAX_STEPS; index++) {
    const decision = await decide(tc, goal, steps);
    if (decision.action === "finish") {
      tc.log.info({ agentSteps: steps.length, pending: pending.length, durationMs: Date.now() - started }, "Agent run done");
      return { status: pending.length > 0 ? "needs_approval" : "done", summary: decision.summary, steps, pending };
    }

    const step: AgentStep = { tool: decision.tool, args: decision.args, reason: decision.reason, observation: null };
    steps.push(step);
    const tool = findTool(decision.tool);
    if (!tool) {
      step.observation = { error: `Unknown tool. Use one of: ${TOOLS.map((t) => t.name).join(", ")}` };
      continue;
    }
    const args = tool.args.safeParse(decision.args);
    if (!args.success) {
      step.observation = { error: "Invalid args", issues: args.error.issues.slice(0, 5).map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
      continue;
    }
    if (tool.mutates) {
      pending.push({ id: randomUUID(), tool: tool.name, args: args.data, reason: decision.reason });
      step.observation = { queued: true, note: "Waits for human approval. Do not call it again." };
      continue;
    }
    try {
      step.observation = clip(await tool.run(args.data, tc));
    } catch (error) {
      step.observation = { error: error instanceof AppError ? error.message : "Tool failed" };
    }
  }

  tc.log.warn({ agentSteps: steps.length, durationMs: Date.now() - started }, "Agent hit the step limit");
  return { status: pending.length > 0 ? "needs_approval" : "step_limit", summary: "Stopped after the step limit.", steps, pending };
}
