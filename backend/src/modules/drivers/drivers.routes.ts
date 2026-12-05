/**
 * modules/drivers/drivers.routes.ts
 *
 * What: office (office login):
 *       GET    /drivers                              (list, with hasCnp / hasPin, never the CNP)
 *       POST   /drivers          { name, cnp?, pin? } (adds a driver)
 *       PATCH  /drivers/:driverId { name?, cnp?, pin? } (null removes the CNP / PIN)
 *       DELETE /drivers/:driverId
 *       DELETE /drivers/:driverId/sessions            (sign the driver out of every phone)
 *       driver app, public:
 *       POST   /drivers/login    { cnp, pin? }        → { driver: { id, name }, token }
 *       POST   /drivers/logout                         ("Not you?", Bearer driver token)
 *       driver app, driver token whose driverId is the one in the address (401 / 403):
 *       GET  /drivers/:driverId/trips                        (approved trips + papers they sent)
 *       POST /drivers/:driverId/shipments                    { plate } (Send papers: starts a draft)
 *       POST /drivers/:driverId/trips/:tripId/delivered
 *       POST /drivers/:driverId/trips/:tripId/documents      (papers: invoice / CMR / aviz; road: CMR / aviz)
 *       POST /drivers/:driverId/trips/:tripId/truck-change   { plate } (TRUCK CHANGED)
 * Why:  the driver routes show only the driver's view (no prices, no supplier) and can change
 *       nothing but declared → delivered, start papers, add photos and report a truck change
 *       (the office reads, checks and sends to ANAF). The CNP is never in an answer or a log.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { RouteDeps } from "../../app";
import { listDrivers } from "../../db/drivers.repo";
import { createDriverGuard } from "../../middleware/driverGuard";
import { parseInput } from "../../middleware/errors";
import { bearerToken } from "../../security/driverTokens";
import { imageBase64Schema } from "../ai/image";
import { plateSchema } from "../shipments/shipments.schema";
import { DOCUMENT_KINDS } from "../shipments/shipments.types";
import { currentUser } from "../../middleware/authGuard";
import { createAttemptLimiter, createDriver, driverLogin, driverLogout, signOutEverywhere, updateDriver } from "./driverAuth.service";
import { addTripPhoto, deleteDriver, listTrips, markDelivered, reportTruckChange, startPapers } from "./drivers.service";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const driverParams = z.object({ driverId: id });
const tripParams = z.object({ driverId: id, tripId: id });
const name = z.string().trim().min(2).max(80);
// Format only here; the date and check digit are checked in the service (400 INVALID_CNP).
const cnp = z.string().trim().regex(/^\d{13}$/, "13 digits");
const pin = z.string().regex(/^\d{4,8}$/, "4 to 8 digits");
const newDriverBody = z.object({ name, cnp: cnp.optional(), pin: pin.optional() }).strict();
const editDriverBody = z
  .object({ name: name.optional(), cnp: cnp.nullable().optional(), pin: pin.nullable().optional() })
  .strict()
  .refine((b) => Object.keys(b).length > 0, "Send name, cnp or pin");
const loginBody = z.object({ cnp, pin: pin.optional() }).strict();
const plateBody = z.object({ plate: plateSchema }).strict();
const tripPhotoSchema = z.object({ kind: z.enum(DOCUMENT_KINDS), imageBase64: imageBase64Schema }).strict();

export function registerDriverRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth, requireRole } = deps;
  const office = { preHandler: [requireAuth, requireRole("user", "admin")] };
  const requireDriver = createDriverGuard(ctx);
  const driver = { preHandler: [requireDriver] };
  // Per phone (IP) and per CNP, LOGIN_RATE_LIMIT_MAX tries a minute.
  const loginTries = createAttemptLimiter(ctx.config.loginRateLimitMax);

  app.get("/drivers", office, async () => listDrivers(ctx.db));

  // The app starts with no drivers: the office adds them. The answer is { id, name } only.
  app.post("/drivers", office, async (request, reply) => {
    return reply.code(201).send(await createDriver(ctx, parseInput(newDriverBody, request.body)));
  });

  // Name, CNP, PIN. Drivers added before driver login have no CNP and need one to sign in.
  app.patch("/drivers/:driverId", office, async (request) => {
    const { driverId } = parseInput(driverParams, request.params);
    return updateDriver(ctx, driverId, parseInput(editDriverBody, request.body));
  });
  // Not while on an open shipment: 409 DRIVER_BUSY.
  app.delete("/drivers/:driverId", office, async (request, reply) => {
    const { driverId } = parseInput(driverParams, request.params);
    deleteDriver(ctx, currentUser(request), driverId);
    return reply.code(204).send();
  });
  // Lost phone: every sign-in of this driver ends.
  app.delete("/drivers/:driverId/sessions", office, async (request, reply) => {
    signOutEverywhere(ctx, parseInput(driverParams, request.params).driverId);
    return reply.code(204).send();
  });

  app.post("/drivers/login", async (request) => {
    return driverLogin(ctx, parseInput(loginBody, request.body), request.ip, loginTries, request.log);
  });
  // No valid token needed: signing out must always work.
  app.post("/drivers/logout", async (request, reply) => {
    driverLogout(ctx, bearerToken(request.headers.authorization));
    return reply.code(204).send();
  });

  app.get("/drivers/:driverId/trips", driver, async (request) => {
    const { driverId } = parseInput(driverParams, request.params);
    return listTrips(ctx, driverId);
  });

  app.post("/drivers/:driverId/trips/:tripId/delivered", driver, async (request) => {
    const { driverId, tripId } = parseInput(tripParams, request.params);
    return markDelivered(ctx, driverId, tripId);
  });

  app.post("/drivers/:driverId/trips/:tripId/truck-change", driver, async (request) => {
    const { driverId, tripId } = parseInput(tripParams, request.params);
    return reportTruckChange(ctx, driverId, tripId, parseInput(plateBody, request.body).plate);
  });

  // Per caller the same rate as the AI routes, and a cap on open papers per driver.
  app.post(
    "/drivers/:driverId/shipments",
    { preHandler: [requireDriver], config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { driverId } = parseInput(driverParams, request.params);
      const trip = startPapers(ctx, driverId, parseInput(plateBody, request.body).plate);
      return reply.code(201).send(trip);
    },
  );

  // Photos are big and each one runs the model: the photo body limit, and per caller the
  // same rate as the AI routes.
  app.post(
    "/drivers/:driverId/trips/:tripId/documents",
    { preHandler: [requireDriver], bodyLimit: ctx.config.ai.maxBodyBytes, config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request) => {
      const { driverId, tripId } = parseInput(tripParams, request.params);
      return addTripPhoto(ctx, driverId, tripId, parseInput(tripPhotoSchema, request.body), request.log);
    },
  );
}
