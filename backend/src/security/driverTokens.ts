/**
 * security/driverTokens.ts
 *
 * What: the driver app's sign-in token: a signed JWT (role "driver", the driverId, the id of
 *       its row in driver_sessions), valid DRIVER_TOKEN_TTL_DAYS (30 by default).
 * Why:  drivers are often offline on the road, so the token lives long; it is still revocable,
 *       because every request also checks its driver_sessions row (logout deletes it).
 *       Its own audience: an office route never accepts it, and a driver route never accepts
 *       an office token.
 */
import jwt from "jsonwebtoken";
import type { AppConfig } from "../config/env";
import { PROJECT_NAME } from "../config/project";
import { JWT_ISSUER } from "./tokens";

const DRIVER_AUDIENCE = `${PROJECT_NAME}-driver`;
const JWT_ALGORITHM = "HS256";

export interface DriverTokenPayload {
  driverId: string;
  sessionId: string;
}

export function signDriverToken(payload: DriverTokenPayload, config: AppConfig): string {
  return jwt.sign({ role: "driver", sid: payload.sessionId }, config.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    subject: payload.driverId,
    issuer: JWT_ISSUER,
    audience: DRIVER_AUDIENCE,
    expiresIn: config.driverTokenTtlDays * 24 * 60 * 60,
  });
}

/** The payload, or null when the token is invalid, expired or not a driver token. */
export function verifyDriverToken(token: string, config: AppConfig): DriverTokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.jwtSecret, { algorithms: [JWT_ALGORITHM], issuer: JWT_ISSUER, audience: DRIVER_AUDIENCE });
    if (typeof decoded === "string" || typeof decoded.sub !== "string" || decoded["role"] !== "driver") return null;
    const sid: unknown = decoded["sid"];
    return typeof sid === "string" ? { driverId: decoded.sub, sessionId: sid } : null;
  } catch {
    return null;
  }
}

/** Reads "Authorization: Bearer <token>". */
export function bearerToken(header: string | undefined): string | null {
  return typeof header === "string" && header.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
}
