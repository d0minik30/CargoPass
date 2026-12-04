/**
 * modules/shipments/shipments.routes.ts
 *
 * What: the operator's shipment routes (docs/PROJECT.md §2.6). Answers are the
 *       plain Shipment / Shipment[] the app's services/shipments.ts expects.
 *       Each route: guard → validate → service.
 */
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../../app";
import { currentUser } from "../../middleware/authGuard";
import { parseInput } from "../../middleware/errors";
import { addDocumentSchema, shipmentIdParamSchema, updateShipmentSchema } from "./shipments.schema";
import { submitShipment } from "./submit";
import { addDocument, approveShipment, createShipment, getShipment, getXml, listShipments, updateShipment } from "./shipments.service";

export function registerShipmentRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth, requireRole } = deps;
  const operators = { preHandler: [requireAuth, requireRole("user", "admin")] };

  app.get("/shipments", operators, async () => listShipments(ctx));

  app.post("/shipments", operators, async (request, reply) => {
    return reply.status(201).send(createShipment(ctx, currentUser(request)));
  });

  app.get("/shipments/:id", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return getShipment(ctx, id);
  });

  app.patch("/shipments/:id", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    const body = parseInput(updateShipmentSchema, request.body);
    return updateShipment(ctx, currentUser(request), id, body);
  });

  app.post("/shipments/:id/documents", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    const body = parseInput(addDocumentSchema, request.body);
    return addDocument(ctx, currentUser(request), id, body);
  });

  app.post("/shipments/:id/approve", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return approveShipment(ctx, currentUser(request), id);
  });

  app.post("/shipments/:id/submit", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return submitShipment(ctx, currentUser(request), id);
  });

  app.get("/shipments/:id/xml", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return getXml(ctx, id);
  });
}
