/**
 * modules/ai/image.ts
 *
 * What: turns the `imageBase64` a phone sends into a checked ModelImage.
 * Why:  the type is read from the file's first bytes ("magic numbers"),
 *       never from what the client claims, and anything that is not a
 *       JPEG, PNG, WebP or GIF is refused before it reaches a model.
 */
import { z } from "zod";
import { AppError } from "../../middleware/errors";
import type { ImageMediaType, ModelImage } from "./modelCall";

/** Optional image field for task input schemas. Size is capped by AI_MAX_BODY_BYTES. */
export const imageBase64Schema = z
  .string()
  .min(16)
  .regex(/^(data:image\/[a-z]+;base64,)?[A-Za-z0-9+/=\s]+$/, "must be base64 (optionally a data: URL)");

const SIGNATURES: Array<{ mediaType: ImageMediaType; matches: (bytes: Buffer) => boolean }> = [
  { mediaType: "image/jpeg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mediaType: "image/png", matches: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mediaType: "image/gif", matches: (b) => b.subarray(0, 4).toString("latin1") === "GIF8" },
  {
    mediaType: "image/webp",
    matches: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  },
];

/** Strips a data: prefix and whitespace, checks the format, returns the image. */
export function toModelImage(imageBase64: string): ModelImage {
  const base64 = imageBase64.replace(/^data:image\/[a-z]+;base64,/, "").replace(/\s+/g, "");
  const head = Buffer.from(base64.slice(0, 24), "base64");
  const signature = SIGNATURES.find((candidate) => candidate.matches(head));
  if (!signature) {
    throw new AppError(400, "UNSUPPORTED_IMAGE", "The image must be a JPEG, PNG, WebP or GIF.");
  }
  return { base64, mediaType: signature.mediaType };
}
