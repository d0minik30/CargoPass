/**
 * modules/drivers/drivers.routes.ts
 *
 * What: GET /drivers, the driver accounts the operator can assign a shipment to.
 * Why:  the operator's driver picker. Drivers themselves cannot list other drivers.
 */
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../../app";
import { listDrivers } from "../../db/users.repo";

export function registerDriverRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth, requireRole } = deps;
  const operators = { preHandler: [requireAuth, requireRole("user", "admin")] };

  app.get("/drivers", operators, async () => ({ drivers: listDrivers(ctx.db) }));
}
