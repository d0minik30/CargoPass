/**
 * modules/ai/ai.routes.ts
 *
 * What: GET /ai/tasks, POST /ai/run, GET /ai/health. All require login.
 * Why:  AI calls are slow and (with a cloud provider) cost money, so they
 *       get a stricter rate limit PER USER, and only /ai/run accepts the
 *       large bodies a base64 phone photo needs.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { RouteDeps } from "../../app";
import { parseInput } from "../../middleware/errors";
import { verifyAccessToken } from "../../security/tokens";
import { runTaskBodySchema } from "./ai.schema";
import { runTask } from "./runner";
import { getTask, listTasks } from "./tasks";

/**
 * Route config for the AI rate limit, counted PER USER (also used by /agent).
 * The rate limit runs before the auth guard, so it reads the user id from
 * the (verified) token itself. Without a valid token it falls back to the
 * IP address; the auth guard then rejects the request anyway.
 */
export function perUserAiLimit(ctx: RouteDeps["ctx"]) {
  const perUserKey = (request: FastifyRequest): string => {
    const header = request.headers.authorization;
    const payload = typeof header === "string" && header.startsWith("Bearer ") ? verifyAccessToken(header.slice(7), ctx.config) : null;
    return payload ? `user:${payload.userId}` : `ip:${request.ip}`;
  };
  return { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute", keyGenerator: perUserKey } };
}

export function registerAiRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth } = deps;
  const aiLimit = perUserAiLimit(ctx);

  app.get("/ai/tasks", { preHandler: [requireAuth] }, async () => ({
    tasks: listTasks().map((task) => ({ id: task.id, description: task.description, acceptsImage: task.acceptsImage })),
  }));

  app.post("/ai/run", { preHandler: [requireAuth], config: aiLimit, bodyLimit: ctx.config.ai.maxBodyBytes }, async (request) => {
    const body = parseInput(runTaskBodySchema, request.body);
    const task = getTask(body.task);
    const result = await runTask(ctx.ai, task, body.input, request.log);
    return { task: task.id, output: result.output, provider: ctx.ai.name, model: ctx.ai.model, durationMs: result.durationMs };
  });

  app.get("/ai/health", { preHandler: [requireAuth], config: aiLimit }, async () => ({
    provider: ctx.ai.name,
    model: ctx.ai.model,
    reachable: await ctx.ai.isReachable(),
  }));
}
