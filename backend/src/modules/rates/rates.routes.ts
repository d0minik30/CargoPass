/**
 * modules/rates/rates.routes.ts
 *
 * What: GET /exchange-rates/:currency?date=YYYY-MM-DD → { currency, rate, date } (lei per unit,
 *       BNR reference rate of that day or the latest earlier one). 404 when BNR has none or
 *       does not answer.
 * Why:  on Review the operator may type a value from an EUR invoice; the app converts it here.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { RouteDeps } from "../../app";
import { AppError, parseInput } from "../../middleware/errors";
import { romanianDate } from "../shipments/declaration";

const params = z.object({ currency: z.string().regex(/^[A-Za-z]{3}$/) });
const query = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD").optional() }).strict();

export function registerRateRoutes(app: FastifyInstance, deps: RouteDeps): void {
  const { ctx, requireAuth, requireRole } = deps;
  app.get("/exchange-rates/:currency", { preHandler: [requireAuth, requireRole("user", "admin")] }, async (request) => {
    const { currency } = parseInput(params, request.params);
    const { date } = parseInput(query, request.query);
    const rate = await ctx.rates(currency, date ?? romanianDate());
    if (!rate) throw new AppError(404, "NO_RATE", "No BNR rate for this currency and day (or BNR did not answer)");
    return rate;
  });
}
