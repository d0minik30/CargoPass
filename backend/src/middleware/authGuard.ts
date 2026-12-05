/**
 * middleware/authGuard.ts
 *
 * What: a check that runs before protected routes. It reads the
 *       "Authorization: Bearer <access token>" header, verifies the token
 *       and attaches the logged-in user to the request.
 *       OFFICE_LOGIN=off (the default): no login page. A request without a valid
 *       token acts as the one office account.
 * Why:  authentication happens in ONE place on the server. The mobile app
 *       hiding a button is never a security control.
 */
import type { FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import type { AppContext } from "../context";
import { ensureOfficeUser, findUserById, type Role } from "../db/users.repo";
import { verifyAccessToken } from "../security/tokens";
import { unauthorized } from "./errors";

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
}

// Tell TypeScript that requests can carry our user object.
declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

export function createAuthGuard(ctx: AppContext): preHandlerAsyncHookHandler {
  return async function requireAuth(request) {
    const header = request.headers.authorization;
    const payload =
      typeof header === "string" && header.startsWith("Bearer ") ? verifyAccessToken(header.slice("Bearer ".length), ctx.config) : null;

    // Load the user on every request: if the account was removed or its role
    // changed, the old token must not keep its old power for 15 minutes.
    // shortcut: OFFICE_LOGIN=off lets anyone who reaches the server act as the office (see docs/GAPS.md).
    const user = payload ? findUserById(ctx.db, payload.userId) : undefined;
    const acting = user ?? (ctx.config.officeLogin === "off" ? ensureOfficeUser(ctx.db) : undefined);
    if (!acting) throw unauthorized();

    request.authUser = { id: acting.id, email: acting.email, role: acting.role };
  };
}

/** Returns the logged-in user. Only call in routes protected by the auth guard. */
export function currentUser(request: FastifyRequest): AuthUser {
  if (!request.authUser) throw unauthorized();
  return request.authUser;
}
