/**
 * middleware/authGuard.ts
 *
 * What: a check that runs before protected routes. It reads the
 *       "Authorization: Bearer <access token>" header, verifies the token
 *       and attaches the logged-in user to the request.
 * Why:  authentication happens in ONE place on the server. The mobile app
 *       hiding a button is never a security control.
 */
import type { FastifyRequest, preHandlerAsyncHookHandler } from "fastify";
import type { AppContext } from "../context";
import { findUserById, type Role } from "../db/users.repo";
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
    if (typeof header !== "string" || !header.startsWith("Bearer ")) throw unauthorized();

    const payload = verifyAccessToken(header.slice("Bearer ".length), ctx.config);
    if (!payload) throw unauthorized();

    // Load the user on every request: if the account was removed or its role
    // changed, the old token must not keep its old power for 15 minutes.
    const user = findUserById(ctx.db, payload.userId);
    if (!user) throw unauthorized();

    request.authUser = { id: user.id, email: user.email, role: user.role };
  };
}

/** Returns the logged-in user. Only call in routes protected by the auth guard. */
export function currentUser(request: FastifyRequest): AuthUser {
  if (!request.authUser) throw unauthorized();
  return request.authUser;
}
