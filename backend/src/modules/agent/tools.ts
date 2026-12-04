/**
 * modules/agent/tools.ts
 *
 * What: the actions the agent may take. Each tool has zod-checked arguments
 *       and plain code that does the work.
 * Why:  "the model chooses, code does". The model never calculates or writes
 *       to the database itself: it picks a tool, our code runs it.
 *       Tools with `mutates: true` are NEVER run by the loop; they are queued
 *       and run only after a human approves them (agent.routes.ts).
 *
 * Theme day: add a tool for your B2B field = one entry in TOOLS below.
 */
import { z, type ZodType } from "zod";
import type { AppContext } from "../../context";
import type { AuthUser } from "../../middleware/authGuard";
import { runTask, type RunnerLog } from "../ai/runner";
import { getTask } from "../ai/tasks";
import { createItem } from "../items/items.service";

/** What a tool can see while it runs. */
export interface ToolContext {
  ctx: AppContext;
  user: AuthUser;
  log: RunnerLog;
  /** The document the run started with (text and/or photo). Tools read it from here, so the model never has to copy it. */
  document: { text?: string; imageBase64?: string };
}

export interface AgentTool<A> {
  name: string;
  /** One line the model reads to decide when to use the tool. Include the argument shape. */
  description: string;
  args: ZodType<A>;
  /** True = changes data or sends something: needs human approval first. */
  mutates: boolean;
  run: (args: A, tc: ToolContext) => Promise<unknown>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyAgentTool = AgentTool<any>;

const defineTool = <A>(tool: AgentTool<A>): AgentTool<A> => tool;

/** Splits `total` by weights in whole cents; the parts always add up to the total exactly. */
export function splitByWeight(total: number, shares: { name: string; weight: number }[]): { name: string; amount: number }[] {
  const totalCents = Math.round(total * 100);
  const weightSum = shares.reduce((sum, share) => sum + share.weight, 0);
  const exact = shares.map((share) => (totalCents * share.weight) / weightSum);
  const cents = exact.map(Math.floor);
  let left = totalCents - cents.reduce((sum, value) => sum + value, 0);
  // Largest remainder first, so rounding is fair and deterministic.
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    cents[index]! += 1;
    left -= 1;
  }
  return shares.map((share, index) => ({ name: share.name, amount: cents[index]! / 100 }));
}

const name = z.string().trim().min(1).max(100);

export const TOOLS: readonly AnyAgentTool[] = [
  defineTool({
    name: "extract_fields",
    description: 'Read the attached document and return the named fields (null when missing). Args: {"fields": ["total", "due_date"]}',
    args: z.object({ fields: z.array(name).min(1).max(15) }).strict(),
    mutates: false,
    run: async (args, tc) => {
      const text = tc.document.text ?? "(no text, see the photo)";
      const input = { text, fields: args.fields, ...(tc.document.imageBase64 ? { imageBase64: tc.document.imageBase64 } : {}) };
      return (await runTask(tc.ctx.ai, getTask("extract"), input, tc.log)).output;
    },
  }),
  defineTool({
    name: "split_cost",
    description: 'Split an amount between parties by weight, exact to the cent. Args: {"total": 300, "shares": [{"name": "Ap. 1", "weight": 2}]}',
    args: z
      .object({
        total: z.number().positive().max(100_000_000),
        shares: z.array(z.object({ name, weight: z.number().positive().max(1_000_000) }).strict()).min(1).max(500),
      })
      .strict(),
    mutates: false,
    run: async (args) => ({ total: args.total, parts: splitByWeight(args.total, args.shares) }),
  }),
  defineTool({
    name: "draft_message",
    description: 'Write a draft message for a human to review. Nothing is sent. Args: {"to": "Ap. 1", "subject": "...", "body": "..."}',
    args: z.object({ to: name, subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(4000) }).strict(),
    mutates: false,
    run: async (args) => ({ draft: args, sent: false }),
  }),
  defineTool({
    name: "create_record",
    description: 'Save a record (e.g. an invoice, a task, a payment due). Needs human approval. Args: {"title": "...", "data": {...}}',
    args: z.object({ title: z.string().trim().min(1).max(200), data: z.record(z.string(), z.unknown()).optional() }).strict(),
    mutates: true,
    run: async (args, tc) => createItem(tc.ctx, tc.user, { title: args.title, data: { ...args.data, createdBy: "agent" } }).item,
  }),
];

export const findTool = (toolName: string): AnyAgentTool | undefined => TOOLS.find((tool) => tool.name === toolName);
