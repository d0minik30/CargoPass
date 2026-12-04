/**
 * modules/drivers/drivers.routes.ts
 *
 * What: GET /drivers, the drivers a shipment can be assigned to.
 * Why:  the operator's driver picker and the driver app's "who are you" list.
 *       Drivers have no login (demo shortcut), so this route is public.
 */
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../../app";
import { listDrivers } from "../../db/drivers.repo";

export function registerDriverRoutes(app: FastifyInstance, deps: RouteDeps): void {
  app.get("/drivers", async () => listDrivers(deps.ctx.db));
}
