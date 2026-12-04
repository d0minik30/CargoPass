/**
 * modules/drivers/drivers.routes.ts
 *
 * What: GET /drivers (the driver list) and the driver app's routes:
 *       GET  /drivers/:driverId/trips
 *       POST /drivers/:driverId/trips/:tripId/delivered
 * Why:  drivers have no login (demo shortcut): the app picks its driver from GET /drivers
 *       and sends that id. These routes are public, so they show only the driver's view
 *       (no prices, no supplier) and can change nothing but declared → delivered.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { RouteDeps } from "../../app";
import { listDrivers } from "../../db/drivers.repo";
import { parseInput } from "../../middleware/errors";
import { listTrips, markDelivered } from "./drivers.service";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const driverParams = z.object({ driverId: id });
const tripParams = z.object({ driverId: id, tripId: id });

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
}
