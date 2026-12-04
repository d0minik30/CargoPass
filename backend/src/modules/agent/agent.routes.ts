/**
 * modules/agent/agent.routes.ts
 *
 * What: GET /agent/tools, POST /agent/run, POST /agent/runs/:runId/actions/:actionId
 *       (approve or reject a queued action). All require login.
 * Why:  the human stays in charge: anything that changes data runs only
 *       through the approval route, and only for the user who started the run.
 *
 * Pending actions live in memory (lost on restart, max 1 hour). Good enough
 * for the demo; move them to a table if they must survive restarts.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { RouteDeps } from "../../app";
import { currentUser } from "../../middleware/authGuard";
import { notFound, parseInput } from "../../middleware/errors";
import { perUserAiLimit } from "../ai/ai.routes";
import { runAgent, type PendingAction } from "./agent";
import { TOOLS, findTool } from "./tools";

const RUN_TTL_MS = 60 * 60 * 1000;
const MAX_RUNS = 1_000;

interface StoredRun {
  ownerId: string;
  createdAt: number;
  pending: Map<string, PendingAction>;
}

const runBodySchema = z
  .object({
    goal: z.string().trim().min(3).max(2000),
    documentText: z.string().max(20_000).optional(),
    imageBase64: z.string().max(15_000_000).optional(),
  })
  .strict();

const actionParamsSchema = z.object({ runId: z.uuid(), actionId: z.uuid() });
const actionBodySchema = z.object({ decision: z.enum(["approve", "reject"]) }).strict();

export function registerAgentRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth } = deps;
  const runs = new Map<string, StoredRun>();
  const limit = perUserAiLimit(ctx);

  const prune = (): void => {
    const now = Date.now();
    for (const [id, run] of runs) if (now - run.createdAt > RUN_TTL_MS || run.pending.size === 0) runs.delete(id);
    // Still too many: drop the oldest (Map keeps insertion order).
    for (const id of runs.keys()) {
      if (runs.size < MAX_RUNS) break;
      runs.delete(id);
    }
  };

  app.get("/agent/tools", { preHandler: [requireAuth] }, async () => ({
    tools: TOOLS.map((tool) => ({ name: tool.name, description: tool.description, needsApproval: tool.mutates })),
  }));

  app.post("/agent/run", { preHandler: [requireAuth], config: limit, bodyLimit: ctx.config.ai.maxBodyBytes }, async (request) => {
    const body = parseInput(runBodySchema, request.body);
    const user = currentUser(request);
    const document = { ...(body.documentText ? { text: body.documentText } : {}), ...(body.imageBase64 ? { imageBase64: body.imageBase64 } : {}) };
    const result = await runAgent({ ctx, user, log: request.log, document }, body.goal);

    const runId = randomUUID();
    if (result.pending.length > 0) {
      prune();
      runs.set(runId, { ownerId: user.id, createdAt: Date.now(), pending: new Map(result.pending.map((action) => [action.id, action])) });
    }
    return { runId, ...result, provider: ctx.ai.name, model: ctx.ai.model };
  });

  app.post("/agent/runs/:runId/actions/:actionId", { preHandler: [requireAuth] }, async (request) => {
    const { runId, actionId } = parseInput(actionParamsSchema, request.params);
    const { decision } = parseInput(actionBodySchema, request.body);
    const user = currentUser(request);
    const run = runs.get(runId);
    // Someone else's run answers exactly like a missing one.
    const action = run && run.ownerId === user.id && Date.now() - run.createdAt <= RUN_TTL_MS ? run.pending.get(actionId) : undefined;
    if (!run || !action) throw notFound();

    run.pending.delete(actionId); // one use only, also on failure
    if (decision === "reject") return { actionId, status: "rejected" };

    const tool = findTool(action.tool);
    if (!tool) throw notFound();
    const result = await tool.run(tool.args.parse(action.args), { ctx, user, log: request.log, document: {} });
    return { actionId, status: "done", result };
  });
}
