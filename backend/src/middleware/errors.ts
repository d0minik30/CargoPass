/**
 * middleware/errors.ts
 *
 * What: `AppError`, the one error type our own code throws on purpose,
 *       plus helpers for the common cases.
 * Why:  an AppError carries a status code, a stable machine-readable `code`
 *       and a message that is SAFE to show to a client. Anything that is not
 *       an AppError is treated as a bug and hidden behind a generic message
 *       (see errorHandler.ts).
 */
import type { ZodType } from "zod";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    /** Optional safe extra data, e.g. which fields failed validation. */
    public readonly details?: unknown,
    /** The original error. Logged on the server, never sent to the client. */
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = "AppError";
  }
}

export const unauthorized = (): AppError => new AppError(401, "UNAUTHORIZED", "Authentication required.");

export const forbidden = (): AppError => new AppError(403, "FORBIDDEN", "You are not allowed to do this.");

/**
 * Used both for "does not exist" and for "exists but is not yours".
 * Giving the same answer in both cases means a user cannot probe
 * which item ids exist.
 */
export const notFound = (): AppError => new AppError(404, "NOT_FOUND", "Not found.");

/**
 * Validates untrusted input (body, query, params) with a zod schema.
 * On failure the client learns WHICH fields are wrong, never the values.
 */
export function parseInput<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields = result.error.issues.map((issue) => ({
    field: issue.path.join(".") || "(root)",
    problem: issue.message,
  }));
  throw new AppError(400, "VALIDATION_ERROR", "The request data is not valid.", fields);
}
