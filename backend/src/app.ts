/**
 * app.ts
 *
 * What: builds the Fastify application: security plugins first, then routes.
 * Why:  building the app in a function (instead of at import time) lets the
 *       tests create a fresh app with an in-memory database, and keeps all
 *       server-wide hardening visible in one file.
 */
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance, type preHandlerAsyncHookHandler } from "fastify";
import type { AppContext } from "./context";
import { createAuthGuard } from "./middleware/authGuard";
import { registerErrorHandler } from "./middleware/errorHandler";
import { AppError } from "./middleware/errors";
import { createRoleGuard, type RoleGuardFactory } from "./middleware/roleGuard";
import { registerAiRoutes } from "./modules/ai/ai.routes";
import { registerAnafRoutes } from "./modules/anaf/anaf.routes";
import { registerAuthRoutes } from "./modules/auth/auth.routes";
import { registerDriverRoutes } from "./modules/drivers/drivers.routes";
import { registerRateRoutes } from "./modules/rates/rates.routes";
import { registerShipmentRoutes } from "./modules/shipments/shipments.routes";

/** What every route file receives. */
export interface RouteDeps {
  ctx: AppContext;
  requireAuth: preHandlerAsyncHookHandler;
  requireRole: RoleGuardFactory;
}

export async function buildApp(ctx: AppContext): Promise<FastifyInstance> {
  const { config } = ctx;

  const app = Fastify({
    logger: {
      level: config.logLevel,
      // Belt and braces: if headers are ever logged, tokens are masked.
      redact: ["req.headers.authorization", "req.headers.cookie"],
    },
    // Reject large bodies early (DoS protection). API bodies are small JSON.
    bodyLimit: config.bodyLimitBytes,
    // Only enable behind a reverse proxy, so `request.ip` is the real client.
    trustProxy: config.trustProxy,
  });

  // Security headers (no sniffing, no framing, HSTS, ...).
  await app.register(helmet);

  // CORS: browsers may call the API only from origins listed in CORS_ORIGINS.
  // The default is an empty list = no browser origin allowed. The mobile app
  // is not a browser and is not affected by CORS.
  // methods: the plugin's default is GET,HEAD,POST; the web app also edits with PATCH.
  await app.register(cors, {
    origin: config.corsOrigins.length > 0 ? config.corsOrigins : false,
    methods: ["GET", "HEAD", "POST", "PATCH", "DELETE"],
  });

  // Rate limit per IP address for every route (login gets a stricter one).
  await app.register(rateLimit, {
    max: config.rateLimitMax,
    timeWindow: "1 minute",
    errorResponseBuilder: () => new AppError(429, "RATE_LIMITED", "Too many requests. Please wait and try again."),
  });

  // API answers contain sensitive data: tell every cache not to keep them.
  app.addHook("onSend", async (_request, reply) => {
    void reply.header("Cache-Control", "no-store");
  });

  registerErrorHandler(app);

  const deps: RouteDeps = {
    ctx,
    requireAuth: createAuthGuard(ctx),
    requireRole: createRoleGuard(),
  };

  // Public: used by Docker / monitoring to see if the server is alive.
  // Reveals nothing sensitive.
  app.get("/health", async (_request, reply) => {
    try {
      ctx.db.prepare("SELECT 1").get();
      return { status: "ok", ai: { provider: ctx.ai.name, model: ctx.ai.model }, time: new Date().toISOString() };
    } catch {
      return reply.status(503).send({ status: "unavailable" });
    }
  });

  registerAuthRoutes(app, deps);
  registerDriverRoutes(app, deps);
  registerShipmentRoutes(app, deps);
  registerRateRoutes(app, deps);
  registerAiRoutes(app, deps);
  registerAnafRoutes(app, deps);

  return app;
}
