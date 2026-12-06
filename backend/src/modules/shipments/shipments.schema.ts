/**
 * modules/shipments/shipments.schema.ts
 *
 * What: the exact input the shipment routes accept. `.strict()` everywhere, so a
 *       client cannot set status, checks, UIT or audit through PATCH.
 */
import { z } from "zod";
import { imageBase64Schema } from "../ai/image";
import { DOCUMENT_KINDS } from "./shipments.types";
import { OFFICE_SOURCES } from "./sources";

const text = (max: number) => z.string().trim().max(max);
const country = z.string().regex(/^[A-Z]{2}$/, "use a 2-letter country code").nullable();
const amount = z.number().finite().nonnegative().nullable();

const partnerSchema = z.object({ name: text(200).nullable(), country, taxId: text(30).nullable() }).strict();

const goodsLineSchema = z
  .object({
    description: text(300),
    ncCode: text(20).nullable(),
    quantity: amount,
    unit: text(10).nullable(),
    netKg: amount,
    grossKg: amount,
    valueLei: amount,
  })
  .strict();

const transportSchema = z
  .object({
    // Not trimmed: a plate with spaces must reach the check that flags it.
    plate: z.string().max(30).nullable(),
    carrierName: text(200).nullable(),
    carrierCountry: country,
    /** Optional; when left out, the stored one is kept (the app does not send it yet). */
    carrierCode: text(30).nullable().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").nullable(),
    /** Optional like carrierCode: when left out, the stored one is kept. Not trimmed, as plate. */
    trailerPlate: z.string().max(30).nullable().optional(),
  })
  .strict();

const routeSchema = z
  .object({
    /** ANAF border crossing code (codPtf), 1-38. */
    borderCrossing: z.number().int().min(1).max(38).nullable(),
    endAddress: text(300),
  })
  .strict();

/** PATCH replaces whole parts (partner, goods...), never merges inside them. */
export const updateShipmentSchema = z
  .object({
    partner: partnerSchema.optional(),
    goods: z.array(goodsLineSchema).max(50).optional(),
    transport: transportSchema.optional(),
    route: routeSchema.optional(),
    driverId: z.string().min(1).max(64).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "send at least one field to change" });

/** A PDF (an e-mailed invoice), base64 or a data: URL. Size capped by the route's body limit. */
export const pdfBase64Schema = z
  .string()
  .min(16)
  .regex(/^(data:application\/pdf;base64,)?[A-Za-z0-9+/=\s]+$/, "must be base64 (optionally a data: URL)");

export const addDocumentSchema = z
  .object({
    kind: z.enum(DOCUMENT_KINDS),
    /** The photo (JPEG, PNG, WebP or GIF), base64 or a data: URL. Size capped by AI_MAX_BODY_BYTES. */
    imageBase64: imageBase64Schema.optional(),
    /** Or a PDF (an e-mailed invoice), base64 or a data: URL. Its text layer is read. */
    pdfBase64: pdfBase64Schema.optional(),
    /** Only a reference, no photo (the app's older calls). */
    uri: z.string().max(2048).optional(),
    number: text(50).nullable().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").nullable().optional(),
    /** Who handed the paper to the office (default "office"); driver photos use the driver routes. */
    source: z.enum(OFFICE_SOURCES).optional(),
  })
  .strict()
  .refine((value) => [value.imageBase64, value.pdfBase64, value.uri].filter((v) => v !== undefined).length === 1, {
    message: "send one of imageBase64, pdfBase64 or uri",
  });

/** The buyer's transport e-mail, pasted by the operator. Empty text removes it. */
export const transportRequestSchema = z
  .object({
    text: z.string().max(20_000),
    /** Who sent it (default "buyer"). */
    source: z.enum(OFFICE_SOURCES).optional(),
  })
  .strict();

/** A plate as typed on the road ("cj 99-new") → ANAF's form ("CJ99NEW": capitals and digits, 2-20). */
export const plateSchema = z
  .string()
  .max(30)
  .transform((v) => v.toUpperCase().replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^[0-9A-Z]{2,20}$/, "use capitals and digits, 2-20 characters"));

export const vehicleChangeSchema = z
  .object({
    /** The new plate; left out = the plate the driver reported. */
    plate: plateSchema.optional(),
    /** Why, sent to ANAF as `observatii`. */
    note: text(200).nullable().optional(),
  })
  .strict();

export const confirmSchema = z
  .object({
    kind: z.enum(["full", "partial", "rejected"]),
    /** What was missing or refused; sent to ANAF as `observatii`. */
    note: text(200).nullable().optional(),
  })
  .strict();

export const documentParamsSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  documentId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
});

export const shipmentIdParamSchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });

export type UpdateShipmentInput = z.infer<typeof updateShipmentSchema>;
export type AddDocumentInput = z.infer<typeof addDocumentSchema>;
export type TransportRequestInput = z.infer<typeof transportRequestSchema>;
