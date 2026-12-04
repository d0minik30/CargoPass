/**
 * middleware/roleGuard.ts
 *
 * What: a check that runs after the auth guard and allows a route only for
 *       certain roles (role-based access control, RBAC).
 * Why:  "who may call this route" is written right next to the route and
 *       enforced on the server. Hiding a button in the app is never enough.
 */
import type { preHandlerAsyncHookHandler } from "fastify";
import type { Role } from "../db/users.repo";
import { currentUser } from "./authGuard";
import { forbidden } from "./errors";

export type RoleGuardFactory = (...allowed: Role[]) => preHandlerAsyncHookHandler;

export function createRoleGuard(): RoleGuardFactory {
  return (...allowed) =>
    async function requireRole(request) {
      const user = currentUser(request);
      if (allowed.includes(user.role)) return;

      // Denials are logged (role and route pattern only) so repeated probing
      // shows up in the server log.
      request.log.warn({ userId: user.id, role: user.role, route: request.routeOptions.url ?? "unknown" }, "Access denied");
      throw forbidden();
    };
}
