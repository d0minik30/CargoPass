/**
 * middleware/driverGuard.ts
 *
 * What: the check before every /drivers/:driverId/... route of the phone app. It reads
 *       "Authorization: Bearer <driver token>" (from POST /drivers/login), finds the session and
 *       lets the request through only when the session belongs to :driverId.
 *         no or bad token → 401 · another driver's id → 403
 * Why:  one driver must never see or change another driver's trips; hiding names on the phone is
 *       not a security control, this is.
 *       shortcut: a session never expires; it ends on Log out or when the office gives a new code.
 */
import type { FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import type { AppContext } from "../context";
import { findDriverSession } from "../db/drivers.repo";
import { constantTimeEqual, parseRefreshToken, sha256Hex } from "../security/tokens";
import { forbidden, unauthorized } from "./errors";

declare module "fastify" {
  interface FastifyRequest {
    driverSession?: { id: string; driverId: string };
  }
}

/** The session behind a driver token, or null. */
export function driverSessionOf(ctx: AppContext, request: FastifyRequest): { id: string; driverId: string } | null {
  const header = request.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return null;
  const parsed = parseRefreshToken(header.slice("Bearer ".length));
  if (!parsed) return null;
  const session = findDriverSession(ctx.db, parsed.id);
  if (!session || !constantTimeEqual(session.secretHash, sha256Hex(parsed.secret))) return null;
  return { id: session.id, driverId: session.driverId };
}

export function createDriverGuard(ctx: AppContext): preHandlerAsyncHookHandler {
  return async function requireDriver(request) {
    const session = driverSessionOf(ctx, request);
    if (!session) throw unauthorized();
    const { driverId } = (request.params ?? {}) as { driverId?: string };
    if (driverId !== undefined && driverId !== session.driverId) throw forbidden();
    request.driverSession = session;
  };
}
