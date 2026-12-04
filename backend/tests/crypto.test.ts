/**
 * tests/crypto.test.ts
 * Proves: encryption round-trips, every ciphertext is unique, and ANY change
 * to a stored value (or using it in another row, or with another key) is
 * detected.
 */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DecryptionError, decryptText, encryptText } from "../src/security/crypto";

const newKey = (): Buffer => randomBytes(32);

/** Flips one bit inside one of the dot-separated parts of a ciphertext. */
function tamper(stored: string, partIndex: number): string {
  const parts = stored.split(".");
  const bytes = Buffer.from(parts[partIndex]!, "base64url");
  bytes[0] = bytes[0]! ^ 0x01;
  parts[partIndex] = bytes.toString("base64url");
  return parts.join(".");
}

describe("AES-256-GCM field encryption", () => {
  it("decrypts what it encrypted (round trip), including unicode", () => {
    const key = newKey();
    const text = "Notiță privată 🚆 – conține date personale";
    const stored = encryptText(text, key, "item:1:notes");
    expect(stored).not.toContain("Notiță");
    expect(decryptText(stored, key, "item:1:notes")).toBe(text);
  });

  it("uses the versioned format v1.<iv>.<tag>.<data>", () => {
    const parts = encryptText("hello", newKey(), "ctx").split(".");
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe("v1");
    expect(Buffer.from(parts[1]!, "base64url")).toHaveLength(12); // IV
    expect(Buffer.from(parts[2]!, "base64url")).toHaveLength(16); // auth tag
  });

  it("uses a fresh random IV: same text encrypts differently every time", () => {
    const key = newKey();
    expect(encryptText("same text", key, "ctx")).not.toBe(encryptText("same text", key, "ctx"));
  });

  it("detects tampering with the ciphertext, the auth tag and the IV", () => {
    const key = newKey();
    const stored = encryptText("status is done", key, "ctx");
    expect(() => decryptText(tamper(stored, 3), key, "ctx")).toThrow(DecryptionError); // data
    expect(() => decryptText(tamper(stored, 2), key, "ctx")).toThrow(DecryptionError); // tag
    expect(() => decryptText(tamper(stored, 1), key, "ctx")).toThrow(DecryptionError); // iv
  });

  it("refuses a ciphertext that was copied to another row (context mismatch)", () => {
    const key = newKey();
    const stored = encryptText("belongs to item A", key, "item:A:notes");
    expect(() => decryptText(stored, key, "item:B:notes")).toThrow(DecryptionError);
  });

  it("cannot be decrypted with a different key", () => {
    const stored = encryptText("secret", newKey(), "ctx");
    expect(() => decryptText(stored, newKey(), "ctx")).toThrow(DecryptionError);
  });

  it("rejects malformed values, unknown versions and keys of the wrong size", () => {
    const key = newKey();
    const stored = encryptText("x", key, "ctx");
    expect(() => decryptText("not-a-ciphertext", key, "ctx")).toThrow(DecryptionError);
    expect(() => decryptText(stored.replace(/^v1/, "v9"), key, "ctx")).toThrow(DecryptionError);
    expect(() => encryptText("x", randomBytes(16), "ctx")).toThrow(/32 bytes/);
  });
});
