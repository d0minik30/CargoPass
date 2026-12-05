/**
 * middleware/driverGuard.ts
 *
 * What: the check before every /drivers/:driverId/... route of the driver app: a valid driver
 *       token (401 otherwise) whose driverId is the one in the address (403 otherwise).
 * Why:  before this, anyone who knew a driver id could read that driver's trips and act for them.
 */
import type { preHandlerAsyncHookHandler } from "fastify";
import type { AppContext } from "../context";
import { driverSessionValid } from "../db/drivers.repo";
import { bearerToken, verifyDriverToken } from "../security/driverTokens";
import { forbidden, unauthorized } from "./errors";

export function createDriverGuard(ctx: AppContext): preHandlerAsyncHookHandler {
  return async function requireDriver(request) {
    const token = bearerToken(request.headers.authorization);
    const payload = token ? verifyDriverToken(token, ctx.config) : null;
    // The session row makes the long-lived token revocable (logout, office sign-out, deleted driver).
    if (!payload || !driverSessionValid(ctx.db, payload.sessionId, payload.driverId, new Date().toISOString())) throw unauthorized();
    const { driverId } = (request.params ?? {}) as { driverId?: unknown };
    if (driverId !== payload.driverId) {
      request.log.warn({ route: request.routeOptions.url ?? "unknown" }, "Driver token used for another driver");
      throw forbidden();
    }
  };
}
