/**
 * modules/anaf/anaf.schema.ts: input validation for the ANAF simulator routes.
 */
import { z } from "zod";

/** Declarant CUI without "RO", as ANAF's path expects. */
const cif = z.string().regex(/^\d{2,10}$/, "must be the CUI without RO (2-10 digits)");

export const uploadParamsSchema = z.object({ cif });
/** The raw XML text; an empty body is passed on so the client can answer like ANAF. */
export const xmlBodySchema = z.string().default("");
export const statusParamsSchema = z.object({ index: z.coerce.number().int().positive() });
export const listParamsSchema = z.object({ days: z.coerce.number().int().min(1).max(60), cif });
