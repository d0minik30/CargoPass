/**
 * modules/shipments/shipments.routes.ts
 *
 * What: the operator's shipment routes (docs/PROJECT.md §2.6). Answers are the
 *       plain Shipment / Shipment[] the app's web/services/shipments.ts expects.
 *       Each route: guard → validate → service.
 */
import type { FastifyInstance } from "fastify";
import type { RouteDeps } from "../../app";
import { currentUser } from "../../middleware/authGuard";
import { parseInput } from "../../middleware/errors";
import { addDocumentSchema, confirmSchema, vehicleChangeSchema, documentParamsSchema, shipmentIdParamSchema, transportRequestSchema, updateShipmentSchema } from "./shipments.schema";
import { perUserAiLimit } from "../ai/ai.routes";
import { confirmDelivery } from "./confirm";
import { changeVehicle, refuseTruckChange } from "./vehicle";
import { extractShipment } from "./extract";
import { submitShipment } from "./submit";
import { COMPANY_NAME, DECLARANT_CUI } from "./declaration";
import { addDocument, approveShipment, removeShipment, removeDocument, getDocumentImage, createShipment, getShipment, getXml, listShipments, setTransportRequest, updateShipment } from "./shipments.service";

export function registerShipmentRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth, requireRole } = deps;
  const operators = { preHandler: [requireAuth, requireRole("user", "admin")] };

  app.get("/shipments", operators, async () => listShipments(ctx));

  /** Our company, as declared to ANAF (the office header shows it). */
  app.get("/company", operators, async () => ({ name: COMPANY_NAME, cui: DECLARANT_CUI }));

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

  // Photos are bigger than the global body limit: this route takes up to AI_MAX_BODY_BYTES.
  app.post("/shipments/:id/documents", { ...operators, bodyLimit: ctx.config.ai.maxBodyBytes }, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    const body = parseInput(addDocumentSchema, request.body);
    return addDocument(ctx, currentUser(request), id, body);
  });

  app.post("/shipments/:id/request", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    const body = parseInput(transportRequestSchema, request.body);
    return setTransportRequest(ctx, currentUser(request), id, body);
  });

  app.get("/shipments/:id/documents/:documentId/image", operators, async (request, reply) => {
    const { id, documentId } = parseInput(documentParamsSchema, request.params);
    const image = getDocumentImage(ctx, id, documentId);
    return reply.type(image.mediaType).send(image.data);
  });

  app.delete("/shipments/:id", operators, async (request, reply) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    removeShipment(ctx, id);
    return reply.code(204).send();
  });

  app.delete("/shipments/:id/documents/:documentId", operators, async (request) => {
    const { id, documentId } = parseInput(documentParamsSchema, request.params);
    return removeDocument(ctx, currentUser(request), id, documentId);
  });

  // Reading photos calls the model: same per-user rate limit as POST /ai/run.
  app.post("/shipments/:id/extract", { ...operators, config: perUserAiLimit(ctx) }, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return extractShipment(ctx, currentUser(request), id, request.log);
  });

  app.post("/shipments/:id/approve", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return approveShipment(ctx, currentUser(request), id);
  });

  app.post("/shipments/:id/submit", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return submitShipment(ctx, currentUser(request), id);
  });

  app.post("/shipments/:id/confirm", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    const body = parseInput(confirmSchema, request.body);
    return confirmDelivery(ctx, currentUser(request), id, body);
  });

  app.post("/shipments/:id/vehicle", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    const body = parseInput(vehicleChangeSchema, request.body ?? {});
    return changeVehicle(ctx, currentUser(request), id, body);
  });

  app.delete("/shipments/:id/truck-change", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return refuseTruckChange(ctx, currentUser(request), id);
  });

  app.get("/shipments/:id/xml", operators, async (request) => {
    const { id } = parseInput(shipmentIdParamSchema, request.params);
    return getXml(ctx, id);
  });
}
