/**
 * modules/ai/ai.schema.ts
 *
 * What: the body of POST /ai/run. The task's own schema validates `input`.
 */
import { z } from "zod";

export const runTaskBodySchema = z
  .object({
    task: z.string().min(1).max(64),
    input: z.unknown(),
  })
  .strict();
