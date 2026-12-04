/**
 * modules/items/items.schema.ts
 *
 * What: the exact shape of the data the item routes accept.
 * Why:  input validation is the first line of defence. `.strict()` rejects
 *       unknown fields, so a client cannot sneak in e.g. `ownerId` when
 *       creating an item ("mass assignment").
 *
 * Theme day: add real fields here (and as columns in db/schema.ts) instead
 * of keeping everything inside `data`.
 */
import { z } from "zod";

/** Largest accepted `data` object, measured as JSON text. */
export const MAX_DATA_JSON_CHARS = 16_000;

/** Free-form status, e.g. "open", "done", "in_progress". */
const statusSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9_-]{1,32}$/, "use 1-32 lowercase letters, digits, - or _");

/** Any JSON object for theme-specific fields, with a size limit. */
const dataSchema = z
  .record(z.string(), z.unknown())
  .refine((value) => JSON.stringify(value).length <= MAX_DATA_JSON_CHARS, {
    message: `must be at most ${MAX_DATA_JSON_CHARS} characters as JSON`,
  });

export const createItemSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    status: statusSchema.optional(),
    data: dataSchema.optional(),
    /**
     * Optional id invented by the phone. If the phone sends the same create
     * twice (bad network, retry), the server stores it only once.
     */
    clientRequestId: z.uuid().optional(),
  })
  .strict();

/** PATCH: every field optional, but at least one must be present. */
export const updateItemSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    status: statusSchema.optional(),
    /** Replaces the whole `data` object (no deep merge). */
    data: dataSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "send at least one field to change" });

export const listItemsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const itemIdParamSchema = z.object({ id: z.uuid() });

export type CreateItemInput = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
