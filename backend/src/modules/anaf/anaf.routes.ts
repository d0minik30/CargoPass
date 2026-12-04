/**
 * modules/anaf/anaf.routes.ts
 *
 * What: ANAF e-Transport's three calls under our own prefix, logged-in users only:
 *       POST /anaf-sim/upload/ETRANSP/:cif/2   (body: application/xml, up to 5 MB)
 *       GET  /anaf-sim/stareMesaj/:index
 *       GET  /anaf-sim/lista/:days/:cif
 * Why:  lets the app and testers call the simulator exactly like the real API. The shipments
 *       module does not use these routes; it calls ctx.anaf directly.
 */
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../../app";
import { currentUser } from "../../middleware/authGuard";
import { notFound, parseInput } from "../../middleware/errors";
import { perUserAiLimit } from "../ai/ai.routes";
import { listParamsSchema, statusParamsSchema, uploadParamsSchema, xmlBodySchema } from "./anaf.schema";

/** Bigger than the API's default limit, on the upload route only. */
const XML_BODY_LIMIT = 5 * 1024 * 1024;
const UPLOADS_PER_MINUTE = 60;

export function registerAnafRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth } = deps;

  // Encapsulated: the XML body parser exists only inside this plugin, not for other routes.
  void app.register(async (scope) => {
    scope.addContentTypeParser(
      ["application/xml", "text/xml"],
      { parseAs: "string", bodyLimit: XML_BODY_LIMIT },
      (_request, body, done) => done(null, body),
    );

    scope.post(
      "/anaf-sim/upload/ETRANSP/:cif/2",
      {
        preHandler: [requireAuth],
        bodyLimit: XML_BODY_LIMIT,
        // Each upload runs the full ANAF rule set; cap it per user (same per-user key as the AI routes).
        config: { rateLimit: { ...perUserAiLimit(ctx).rateLimit, max: UPLOADS_PER_MINUTE } },
      },
      async (request) => {
        const { cif } = parseInput(uploadParamsSchema, request.params);
        const xml = parseInput(xmlBodySchema, request.body);
        return ctx.anaf.upload(xml, cif, currentUser(request).id);
      },
    );

    scope.get("/anaf-sim/stareMesaj/:index", { preHandler: [requireAuth] }, async (request) => {
      const { index } = parseInput(statusParamsSchema, request.params);
      const status = await ctx.anaf.status(index, currentUser(request).id);
      if (!status) throw notFound();
      return status;
    });

    scope.get("/anaf-sim/lista/:days/:cif", { preHandler: [requireAuth] }, async (request) => {
      const { days, cif } = parseInput(listParamsSchema, request.params);
      return ctx.anaf.list(days, cif, currentUser(request).id);
    });
  });
}
