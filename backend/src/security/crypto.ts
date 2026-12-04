/**
 * security/crypto.ts
 *
 * What: encrypts and decrypts single text fields with AES-256-GCM, using the
 *       one DATA_KEY from the configuration.
 * Why:  an OPTIONAL helper for sensitive columns. If a theme stores
 *       something personal (health notes, locations, ...), encrypt that
 *       column with these two functions and a stolen database file alone
 *       reveals nothing useful (Confidentiality). GCM is "authenticated"
 *       encryption: if anybody changes even one bit of the stored value,
 *       decryption fails instead of returning garbage (Integrity).
 *
 * Stored format (all parts base64url, joined with dots):
 *
 *     v1.<iv>.<authTag>.<ciphertext>
 *
 *   - v1      format version, so the algorithm can be changed later.
 *   - iv      12 random bytes, new for every single encryption. Reusing an
 *             IV with the same key breaks GCM, so it is never reused.
 *   - authTag 16 bytes that prove the ciphertext was not modified.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const FORMAT_VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Thrown for every decryption problem. Deliberately carries no details. */
export class DecryptionError extends Error {
  constructor() {
    super("Could not decrypt value.");
    this.name = "DecryptionError";
  }
}

function assertKey(key: Buffer): void {
  if (key.length !== KEY_BYTES) throw new Error("The data key must be exactly 32 bytes.");
}

/**
 * Encrypts `plaintext` with `key` (pass `ctx.config.dataKey`).
 *
 * `context` says WHERE the value lives (for example "item:<id>:notes").
 * It is mixed into the authentication tag ("additional authenticated data"),
 * so an attacker with database write access cannot copy the ciphertext of
 * one row into another row: decryption there would fail.
 */
export function encryptText(plaintext: string, key: Buffer, context: string): string {
  assertKey(key);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(context, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [FORMAT_VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/**
 * Decrypts a value made by `encryptText`. The same `context` must be given.
 * Throws `DecryptionError` if the value was tampered with, moved to another
 * row, or encrypted with a different key.
 */
export function decryptText(stored: string, key: Buffer, context: string): string {
  assertKey(key);
  const parts = stored.split(".");
  if (parts.length !== 4) throw new DecryptionError();
  const [version, ivPart, tagPart, dataPart] = parts as [string, string, string, string];
  if (version !== FORMAT_VERSION) throw new DecryptionError();

  const iv = Buffer.from(ivPart, "base64url");
  const tag = Buffer.from(tagPart, "base64url");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new DecryptionError();

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(context, "utf8"));
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]);
    return plaintext.toString("utf8");
  } catch {
    // Do not leak WHY it failed (wrong key vs. modified data).
    throw new DecryptionError();
  }
}
