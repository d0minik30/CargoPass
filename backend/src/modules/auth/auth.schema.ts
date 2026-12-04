/**
 * modules/auth/auth.schema.ts
 *
 * What: the exact shape of the data the auth routes accept.
 * Why:  every route validates its input before doing anything else. Length
 *       limits also stop someone from sending a 10 MB "password" to keep
 *       the (deliberately slow) password hasher busy.
 */
import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "../../security/passwords";

export const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

/** Sign-up: no role field. New accounts are always "user". */
export const registerSchema = z
  .object({
    email: z.email().max(254),
    password: z.string().min(MIN_PASSWORD_LENGTH).max(200),
  })
  .strict();

export const refreshSchema = z.object({
  refreshToken: z.string().min(20).max(200),
});
