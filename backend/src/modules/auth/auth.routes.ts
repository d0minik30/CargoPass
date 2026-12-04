/**
 * modules/auth/auth.routes.ts
 *
 * What: POST /auth/register, POST /auth/login, POST /auth/refresh,
 *       POST /auth/logout, GET /me.
 * Why:  demo users can sign up from the app. Registration is rate limited
 *       like login and always creates a normal "user": admins come only
 *       from the seed script.
 */
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../../app";
import { currentUser } from "../../middleware/authGuard";
import { parseInput } from "../../middleware/errors";
import { loginSchema, refreshSchema, registerSchema } from "./auth.schema";
import { login, logout, refreshSession, register } from "./auth.service";

export function registerAuthRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth } = deps;

  // Much stricter rate limit than the rest of the API: this is where
  // password guessing would happen.
  const loginLimit = { rateLimit: { max: ctx.config.loginRateLimitMax, timeWindow: "1 minute" } };
  const refreshLimit = { rateLimit: { max: ctx.config.loginRateLimitMax * 6, timeWindow: "1 minute" } };

  // Same strict limit as login: stops mass account creation.
  app.post("/auth/register", { config: loginLimit }, async (request, reply) => {
    const body = parseInput(registerSchema, request.body);
    return reply.status(201).send(await register(ctx, body.email, body.password));
  });

  app.post("/auth/login", { config: loginLimit }, async (request) => {
    const body = parseInput(loginSchema, request.body);
    return login(ctx, body.email, body.password, request.log);
  });

  app.post("/auth/refresh", { config: refreshLimit }, async (request) => {
    const body = parseInput(refreshSchema, request.body);
    return refreshSession(ctx, body.refreshToken, request.log);
  });

  // No access token required: logging out must work even after it expired.
  app.post("/auth/logout", async (request, reply) => {
    const body = parseInput(refreshSchema, request.body);
    logout(ctx, body.refreshToken);
    return reply.status(204).send();
  });

  app.get("/me", { preHandler: [requireAuth] }, async (request) => {
    return { user: currentUser(request) };
  });
}
