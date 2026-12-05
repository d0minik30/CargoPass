/**
 * scripts/generate-secrets.mjs
 *
 * What: prints fresh random secrets for backend/.env.
 * Why:  secrets must come from a cryptographic random generator, never be
 *       typed by hand or copied from an example.
 *
 * Run:  cd backend && npm run secrets
 *       then copy the lines into backend/.env
 */
import { randomBytes } from "node:crypto";

console.log("# Paste these lines into backend/.env (keep them private!)");
console.log(`DATA_KEY=${randomBytes(32).toString("base64")}`);
console.log(`JWT_SECRET=${randomBytes(48).toString("base64url")}`);
console.log(`CNP_PEPPER=${randomBytes(48).toString("base64url")}`);
