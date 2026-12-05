/**
 * modules/drivers/drivers.routes.ts
 *
 * What: GET /drivers (the driver list), POST /drivers { name } (office adds a driver),
 *       PATCH /drivers/:driverId { name } and DELETE /drivers/:driverId (office), and the
 *       driver app's routes:
 *       GET  /drivers/:driverId/trips                        (approved trips + papers they sent)
 *       POST /drivers/:driverId/shipments                    { plate } (Send papers: starts a draft)
 *       POST /drivers/:driverId/trips/:tripId/delivered
 *       POST /drivers/:driverId/trips/:tripId/documents      (papers: invoice / CMR / aviz; road: CMR / aviz)
 *       POST /drivers/:driverId/trips/:tripId/truck-change   { plate } (TRUCK CHANGED)
 * Why:  drivers have no login (demo shortcut): the app picks its driver from GET /drivers
 *       and sends that id. These routes are public, so they show only the driver's view
 *       (no prices, no supplier) and can change nothing but declared → delivered, start papers,
 *       add photos and report a truck change (the office reads, checks and sends to ANAF).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { RouteDeps } from "../../app";
import { randomUUID } from "node:crypto";
import { insertDriver, listDrivers } from "../../db/drivers.repo";
import { parseInput } from "../../middleware/errors";
import { imageBase64Schema } from "../ai/image";
import { plateSchema } from "../shipments/shipments.schema";
import { DOCUMENT_KINDS } from "../shipments/shipments.types";
import { currentUser } from "../../middleware/authGuard";
import { addTripPhoto, deleteDriver, listTrips, markDelivered, renameDriver, reportTruckChange, startPapers } from "./drivers.service";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const driverParams = z.object({ driverId: id });
const tripParams = z.object({ driverId: id, tripId: id });
const newDriverBody = z.object({ name: z.string().trim().min(2).max(80) }).strict();
const plateBody = z.object({ plate: plateSchema }).strict();
const tripPhotoSchema = z.object({ kind: z.enum(DOCUMENT_KINDS), imageBase64: imageBase64Schema }).strict();

export function registerDriverRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth, requireRole } = deps;

  app.get("/drivers", async () => listDrivers(ctx.db));

  // The app starts with no drivers: the office adds them (operators and admins only).
  app.post("/drivers", { preHandler: [requireAuth, requireRole("user", "admin")] }, async (request, reply) => {
    const { name } = parseInput(newDriverBody, request.body);
    const driver = { id: `d-${randomUUID().slice(0, 8)}`, name };
    insertDriver(ctx.db, driver);
    return reply.code(201).send(driver);
  });

  // The office corrects a name or removes a driver (not while on an open shipment: 409 DRIVER_BUSY).
  const office = { preHandler: [requireAuth, requireRole("user", "admin")] };
  app.patch("/drivers/:driverId", office, async (request) => {
    const { driverId } = parseInput(driverParams, request.params);
    return renameDriver(ctx, driverId, parseInput(newDriverBody, request.body).name);
  });
  app.delete("/drivers/:driverId", office, async (request, reply) => {
    const { driverId } = parseInput(driverParams, request.params);
    deleteDriver(ctx, currentUser(request), driverId);
    return reply.code(204).send();
  });

  app.get("/drivers/:driverId/trips", async (request) => {
    const { driverId } = parseInput(driverParams, request.params);
    return listTrips(ctx, driverId);
  });

  app.post("/drivers/:driverId/trips/:tripId/delivered", async (request) => {
    const { driverId, tripId } = parseInput(tripParams, request.params);
    return markDelivered(ctx, driverId, tripId);
  });

  app.post("/drivers/:driverId/trips/:tripId/truck-change", async (request) => {
    const { driverId, tripId } = parseInput(tripParams, request.params);
    return reportTruckChange(ctx, driverId, tripId, parseInput(plateBody, request.body).plate);
  });

  // No login: per caller the same rate as the AI routes, and a cap on open papers per driver.
  app.post(
    "/drivers/:driverId/shipments",
    { config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { driverId } = parseInput(driverParams, request.params);
      const trip = startPapers(ctx, driverId, parseInput(plateBody, request.body).plate);
      return reply.code(201).send(trip);
    },
  );

  // Photos are big and these routes have no login: the photo body limit, and per caller the
  // same rate as the AI routes.
  app.post(
    "/drivers/:driverId/trips/:tripId/documents",
    { bodyLimit: ctx.config.ai.maxBodyBytes, config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request) => {
      const { driverId, tripId } = parseInput(tripParams, request.params);
      return addTripPhoto(ctx, driverId, tripId, parseInput(tripPhotoSchema, request.body), request.log);
    },
  );
}
