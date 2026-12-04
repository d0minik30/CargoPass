/**
 * modules/drivers/drivers.routes.ts
 *
 * What: GET /drivers (the driver list) and the driver app's routes:
 *       GET  /drivers/:driverId/trips
 *       POST /drivers/:driverId/trips/:tripId/delivered
 *       POST /drivers/:driverId/trips/:tripId/documents      (CMR / aviz photo from the road)
 *       POST /drivers/:driverId/trips/:tripId/truck-change   { plate } (TRUCK CHANGED)
 * Why:  drivers have no login (demo shortcut): the app picks its driver from GET /drivers
 *       and sends that id. These routes are public, so they show only the driver's view
 *       (no prices, no supplier) and can change nothing but declared → delivered, add photos and
 *       report a truck change (the office sends it to ANAF).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { RouteDeps } from "../../app";
import { listDrivers } from "../../db/drivers.repo";
import { parseInput } from "../../middleware/errors";
import { imageBase64Schema } from "../ai/image";
import { plateSchema } from "../shipments/shipments.schema";
import { addTripPhoto, listTrips, markDelivered, reportTruckChange } from "./drivers.service";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const driverParams = z.object({ driverId: id });
const tripParams = z.object({ driverId: id, tripId: id });
const truckChangeSchema = z.object({ plate: plateSchema }).strict();
const tripPhotoSchema = z.object({ kind: z.enum(["cmr", "aviz"]), imageBase64: imageBase64Schema }).strict();

export function registerDriverRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx } = deps;

  app.get("/drivers", async () => listDrivers(ctx.db));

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
    return reportTruckChange(ctx, driverId, tripId, parseInput(truckChangeSchema, request.body).plate);
  });

  // Photos are big and these routes have no login: the photo body limit, and per caller the
  // same rate as the AI routes.
  app.post(
    "/drivers/:driverId/trips/:tripId/documents",
    { bodyLimit: ctx.config.ai.maxBodyBytes, config: { rateLimit: { max: ctx.config.ai.rateLimitMax, timeWindow: "1 minute" } } },
    async (request) => {
      const { driverId, tripId } = parseInput(tripParams, request.params);
      return addTripPhoto(ctx, driverId, tripId, parseInput(tripPhotoSchema, request.body));
    },
  );
}
