/**
 * modules/ai/tasks/extract.ts
 *
 * Task "extract": free text (and an optional photo) -> a JSON object with
 * exactly the fields the request asks for. Useful for almost any theme:
 * turn a note, a receipt photo or a message into structured data.
 *
 * Input:  { text, fields: ["name", "date", ...], imageBase64? }
 * Output: { name: "..." | null, date: "..." | null, ... }
 */
import { z } from "zod";
import { imageBase64Schema } from "../image";
import { untrustedDataRule } from "../untrusted";
import { defineTask } from "./types";

const fieldName = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/, "use letters, digits and _ (max 40, start with a letter)");

const inputSchema = z
  .object({
    text: z.string().max(8000).default(""),
    fields: z
      .array(fieldName)
      .min(1)
      .max(20)
      .refine((fields) => new Set(fields).size === fields.length, { message: "field names must be unique" }),
    imageBase64: imageBase64Schema.optional(),
  })
  .strict()
  .refine((input) => input.text.trim() !== "" || input.imageBase64 !== undefined, {
    message: "send text, an image, or both",
    path: ["text"],
  });

type ExtractInput = z.infer<typeof inputSchema>;
type ExtractOutput = Record<string, string | null>;

/** Offline answer: picks up "field: value" lines, everything else is null. */
function mockExtract(input: ExtractInput): ExtractOutput {
  const output: ExtractOutput = {};
  for (const field of input.fields) {
    const match = new RegExp(`\\b${field}\\s*[:=]\\s*([^\\n,;]+)`, "i").exec(input.text);
    output[field] = match ? match[1]!.trim().slice(0, 500) : null;
  }
  return output;
}

export const extractTask = defineTask<ExtractInput, ExtractOutput>({
  id: "extract",
  description: "Pulls the requested fields out of free text (and an optional photo) as JSON.",
  inputSchema,
  acceptsImage: true,
  redactInput: false,
  userText: (input) => input.text || "(no text, use the photo)",
  systemPrompt: (input, dataTag) =>
    [
      "You extract information and answer with JSON only.",
      `Return one JSON object with exactly these keys: ${input.fields.join(", ")}.`,
      "Each value is a short string taken from the input, or null if the input does not say.",
      input.imageBase64 ? "A photo is attached. Use it as part of the input." : "",
      'Example: keys name, city; input "I am Ana from Cluj" -> {"name":"Ana","city":"Cluj"}',
      untrustedDataRule(dataTag),
    ]
      .filter(Boolean)
      .join("\n"),
  outputSchema: (input) =>
    z.object(Object.fromEntries(input.fields.map((field) => [field, z.string().max(2000).nullable()]))).strict(),
  outputJsonSchema: (input) => ({
    type: "object",
    properties: Object.fromEntries(input.fields.map((field) => [field, { type: ["string", "null"] }])),
    required: [...input.fields],
    additionalProperties: false,
  }),
  mock: mockExtract,
});
