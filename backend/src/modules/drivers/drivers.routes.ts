/**
 * modules/drivers/drivers.routes.ts
 *
 * What: the office's routes: GET /drivers (the list), POST /drivers { name, plate } (adds a driver, answers
 *       its login code once), POST /drivers/:driverId/code (a new code: the phone is logged out),
 *       PATCH /drivers/:driverId { name, plate? }, DELETE /drivers/:driverId. A driver may have a usual
 *       truck (`plate`, required when adding): the phone fills it in on Send papers;
 *       the phone's login: POST /drivers/login { code } → { driver, token }, GET /drivers/me,
 *       POST /drivers/logout; and the driver app's routes (token of that driver only):
 *       GET  /drivers/:driverId/trips                        (approved trips + papers they sent)
 *       POST /drivers/:driverId/shipments                    { plate } (Send papers: starts a draft)
 *       POST /drivers/:driverId/trips/:tripId/delivered
 *       POST /drivers/:driverId/trips/:tripId/documents      (papers: invoice / CMR / aviz; road: CMR / aviz)
 *       POST /drivers/:driverId/trips/:tripId/papers-sent    (all papers sent: read them automatically)
 *       POST /drivers/:driverId/trips/:tripId/truck-change   { plate } (TRUCK CHANGED)
 * Why:  each driver logs in with their own code and sees only their own trips (no list of names on
 *       the phone). The trip routes show only the driver's view (no prices, no supplier) and can
 *       change nothing but declared → delivered, start papers, add photos and report a truck change
 *       (the office reads, checks and sends to ANAF).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { RouteDeps } from "../../app";
import { randomUUID } from "node:crypto";
import { deleteDriverSession, insertDriver, listDrivers } from "../../db/drivers.repo";
import { createDriverGuard, driverSessionOf } from "../../middleware/driverGuard";
import { driverCodeHash, newDriverCode } from "../../security/driverCodes";
import { parseInput } from "../../middleware/errors";
import { imageBase64Schema } from "../ai/image";
import { pdfBase64Schema, plateSchema } from "../shipments/shipments.schema";
import { DOCUMENT_KINDS } from "../shipments/shipments.types";
import { currentUser } from "../../middleware/authGuard";
import { addTripPhoto, deleteDriver, papersSent, driverLogin, listTrips, markDelivered, newCodeFor, reportTruckChange, startPapers, updateDriver } from "./drivers.service";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const driverParams = z.object({ driverId: id });
const tripParams = z.object({ driverId: id, tripId: id });
/** The driver's usual truck: required when adding; an edit may leave it out (kept) but not clear it. */
const driverName = z.string().trim().min(2).max(80);
const newDriverBody = z.object({ name: driverName, plate: plateSchema }).strict();
const editDriverBody = z.object({ name: driverName, plate: plateSchema.optional() }).strict();
const plateBody = z.object({ plate: plateSchema }).strict();
/** One page: a photo, or a PDF (the same files the office can add). */
const tripPhotoSchema = z
  .object({ kind: z.enum(DOCUMENT_KINDS), imageBase64: imageBase64Schema.optional(), pdfBase64: pdfBase64Schema.optional() })
  .strict()
  .refine((body) => (body.imageBase64 === undefined) !== (body.pdfBase64 === undefined), { message: "Send exactly one of imageBase64 or pdfBase64" });
const loginBody = z.object({ code: z.string().trim().min(1).max(40) }).strict();

export function registerDriverRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth, requireRole } = deps;
  const office = { preHandler: [requireAuth, requireRole("user", "admin")] };
  const driverOnly = { preHandler: [createDriverGuard(ctx)] };
  const loginLimit = { config: { rateLimit: { max: ctx.config.loginRateLimitMax, timeWindow: "1 minute" } } };

  // The office's list (the phone never sees it: a driver logs in with their own code).
  app.get("/drivers", office, async () => listDrivers(ctx.db));

  // The app starts with no drivers: the office adds them and gets each one's login code, once.
  app.post("/drivers", office, async (request, reply) => {
    const { name, plate } = parseInput(newDriverBody, request.body);
    const driver = { id: `d-${randomUUID().slice(0, 8)}`, name, plate };
    const code = newDriverCode();
    insertDriver(ctx.db, driver, driverCodeHash(code, ctx.config.dataKey));
    return reply.code(201).send({ ...driver, code });
  });

  // A forgotten code or a lost phone: a new code; the old one and every phone logged in with it stop.
  app.post("/drivers/:driverId/code", office, async (request) => {
    const { driverId } = parseInput(driverParams, request.params);
    return newCodeFor(ctx, driverId);
  });

  // The phone: the driver types their code once and stays logged in.
  app.post("/drivers/login", loginLimit, async (request) => driverLogin(ctx, parseInput(loginBody, request.body).code));
  app.get("/drivers/me", driverOnly, async (request) => {
    const me = listDrivers(ctx.db).find((d) => d.id === request.driverSession!.driverId);
    return { id: me!.id, name: me!.name, plate: me!.plate };
  });
  app.post("/drivers/logout", async (request, reply) => {
    const session = driverSessionOf(ctx, request);
    if (session) deleteDriverSession(ctx.db, session.id);
    return reply.code(204).send();
  });

  // The office corrects a name or the usual truck, or removes a driver (not while on an open shipment: 409 DRIVER_BUSY).
  app.patch("/drivers/:driverId", office, async (request) => {
    const { driverId } = parseInput(driverParams, request.params);
    return updateDriver(ctx, driverId, parseInput(editDriverBody, request.body));
  });
  app.delete("/drivers/:driverId", office, async (request, reply) => {
    const { driverId } = parseInput(driverParams, request.params);
    deleteDriver(ctx, currentUser(request), driverId);
    return reply.code(204).send();
  });

  app.get("/drivers/:driverId/trips", driverOnly, async (request) => {
    const { driverId } = parseInput(driverParams, request.params);
    return listTrips(ctx, driverId);
  });

  app.post("/drivers/:driverId/trips/:tripId/delivered", driverOnly, async (request) => {
    const { driverId, tripId } = parseInput(tripParams, request.params);
    return markDelivered(ctx, driverId, tripId);
  });

  // Starts the model on the papers: per caller the same rate as the AI routes.
  app.post(
    "/drivers/:driverId/trips/:tripId/papers-sent",
    { ...driverOnly, config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request) => {
      const { driverId, tripId } = parseInput(tripParams, request.params);
      return papersSent(ctx, driverId, tripId, request.log);
    },
  );

  app.post("/drivers/:driverId/trips/:tripId/truck-change", driverOnly, async (request) => {
    const { driverId, tripId } = parseInput(tripParams, request.params);
    return reportTruckChange(ctx, driverId, tripId, parseInput(plateBody, request.body).plate);
  });

  // Per caller the same rate as the AI routes, and a cap on open papers per driver.
  app.post(
    "/drivers/:driverId/shipments",
    { ...driverOnly, config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { driverId } = parseInput(driverParams, request.params);
      const trip = startPapers(ctx, driverId, parseInput(plateBody, request.body).plate);
      return reply.code(201).send(trip);
    },
  );

  // Photos are big: the photo body limit, and per caller the same rate as the AI routes.
  app.post(
    "/drivers/:driverId/trips/:tripId/documents",
    { ...driverOnly, bodyLimit: ctx.config.ai.maxBodyBytes, config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request) => {
      const { driverId, tripId } = parseInput(tripParams, request.params);
      return addTripPhoto(ctx, driverId, tripId, parseInput(tripPhotoSchema, request.body), request.log);
    },
  );
}
