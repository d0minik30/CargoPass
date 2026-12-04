/**
 * middleware/errorHandler.ts
 *
 * What: turns every error into a small, uniform JSON answer:
 *         { "error": { "code": "...", "message": "..." } }
 * Why:  clients get generic messages only. Stack traces, SQL errors and
 *       file paths help attackers, so they go to the SERVER log and never
 *       into a response.
 */
import type { FastifyError, FastifyInstance } from "fastify";
import { AppError } from "./errors";

/** Safe public messages for errors raised by Fastify itself (bad JSON, too big...). */
const FRAMEWORK_ERRORS: Record<number, { code: string; message: string }> = {
  400: { code: "BAD_REQUEST", message: "The request could not be understood." },
  404: { code: "NOT_FOUND", message: "Not found." },
  413: { code: "PAYLOAD_TOO_LARGE", message: "The request is too large." },
  415: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Send JSON with Content-Type: application/json." },
  429: { code: "RATE_LIMITED", message: "Too many requests. Please wait and try again." },
};

export function registerErrorHandler(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    void reply.status(404).send({ error: { code: "NOT_FOUND", message: "Not found." } });
  });

  app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
    // 1. Errors we threw on purpose: already safe to show.
    if (error instanceof AppError) {
      // Our own 5xx errors (e.g. the AI service is down) still deserve a log line.
      if (error.statusCode >= 500) request.log.error({ err: error.cause ?? error, code: error.code }, "Request failed");
      void reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
      });
      return;
    }

    // 2. Client mistakes detected by the framework: fixed generic text.
    const statusCode = typeof error.statusCode === "number" ? error.statusCode : 500;
    const known = FRAMEWORK_ERRORS[statusCode];
    if (known) {
      void reply.status(statusCode).send({ error: known });
      return;
    }

    // 3. Everything else is a bug or an outage. Log the details for us,
    //    tell the client nothing useful to an attacker.
    request.log.error({ err: error }, "Unhandled error");
    void reply.status(500).send({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again later." },
    });
  });
}
