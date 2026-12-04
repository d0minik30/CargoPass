/**
 * modules/items/items.routes.ts
 *
 * What: GET/POST /items and GET/PATCH/DELETE /items/:id.
 *       Each route does three things in order:
 *       1. guard (logged in?)  2. validate input  3. call the service.
 * Why:  keeping routes this thin makes it easy to check, route by route,
 *       that nothing skips authentication or validation. The ownership
 *       check is inside the service, so no route can forget it.
 */
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../../app";
import { currentUser } from "../../middleware/authGuard";
import { parseInput } from "../../middleware/errors";
import { createItemSchema, itemIdParamSchema, listItemsQuerySchema, updateItemSchema } from "./items.schema";
import { changeItem, createItem, getItem, listItemsFor, removeItem } from "./items.service";

export function registerItemRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth } = deps;
  const anyUser = { preHandler: [requireAuth] };

  app.get("/items", anyUser, async (request) => {
    const query = parseInput(listItemsQuerySchema, request.query);
    return { items: listItemsFor(ctx, currentUser(request), query.limit, query.offset) };
  });

  app.post("/items", anyUser, async (request, reply) => {
    const body = parseInput(createItemSchema, request.body);
    const { item, created } = createItem(ctx, currentUser(request), body);
    // 201 for a new item, 200 when a retry returned the existing one.
    return reply.status(created ? 201 : 200).send({ item });
  });

  app.get("/items/:id", anyUser, async (request) => {
    const { id } = parseInput(itemIdParamSchema, request.params);
    return { item: getItem(ctx, currentUser(request), id) };
  });

  app.patch("/items/:id", anyUser, async (request) => {
    const { id } = parseInput(itemIdParamSchema, request.params);
    const body = parseInput(updateItemSchema, request.body);
    return { item: changeItem(ctx, currentUser(request), id, body) };
  });

  app.delete("/items/:id", anyUser, async (request, reply) => {
    const { id } = parseInput(itemIdParamSchema, request.params);
    removeItem(ctx, currentUser(request), id);
    return reply.status(204).send();
  });
}
