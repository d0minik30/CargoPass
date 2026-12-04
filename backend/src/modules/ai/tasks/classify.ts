/**
 * modules/ai/tasks/classify.ts
 *
 * Task "classify": text -> one label from a list the request provides,
 * with a confidence and a short reason. Useful for sorting, triaging,
 * tagging or routing in almost any theme.
 *
 * Input:  { text, labels: ["urgent", "normal", ...] }
 * Output: { label: "urgent", confidence: 0.8, reason: "..." }
 */
import { z } from "zod";
import { untrustedDataRule } from "../untrusted";
import { defineTask } from "./types";

const inputSchema = z
  .object({
    text: z.string().trim().min(1).max(8000),
    labels: z
      .array(z.string().trim().min(1).max(50))
      .min(2)
      .max(20)
      .refine((labels) => new Set(labels).size === labels.length, { message: "labels must be unique" }),
  })
  .strict();

type ClassifyInput = z.infer<typeof inputSchema>;
interface ClassifyOutput {
  label: string;
  confidence: number;
  reason: string;
}

/** Offline answer: the first label that appears in the text, else the first label. */
function mockClassify(input: ClassifyInput): ClassifyOutput {
  const text = input.text.toLowerCase();
  const found = input.labels.find((label) => text.includes(label.toLowerCase()));
  return {
    label: found ?? input.labels[0]!,
    confidence: found ? 0.9 : 0.3,
    reason: found ? `[mock] The text mentions "${found}".` : "[mock] No label is mentioned; picked the first one.",
  };
}

export const classifyTask = defineTask<ClassifyInput, ClassifyOutput>({
  id: "classify",
  description: "Picks one of the given labels for a text, with a confidence (0-1) and a short reason.",
  inputSchema,
  acceptsImage: false,
  // Labels are chosen from meaning, not from personal data: remove it first.
  redactInput: true,
  userText: (input) => input.text,
  systemPrompt: (input, dataTag) =>
    [
      "You classify text and answer with JSON only.",
      `Choose exactly one label from: ${input.labels.map((label) => JSON.stringify(label)).join(", ")}.`,
      'Return {"label": <one of the labels>, "confidence": <number 0 to 1>, "reason": <one short sentence>}.',
      'Example: labels "bug", "question"; input "The app crashes on start" -> {"label":"bug","confidence":0.9,"reason":"It describes a crash."}',
      untrustedDataRule(dataTag),
    ].join("\n"),
  outputSchema: (input) =>
    z
      .object({
        label: z.enum(input.labels as [string, ...string[]]),
        confidence: z.number().min(0).max(1),
        reason: z.string().trim().min(1).max(300),
      })
      .strict(),
  outputJsonSchema: (input) => ({
    type: "object",
    properties: {
      label: { type: "string", enum: [...input.labels] },
      confidence: { type: "number", minimum: 0, maximum: 1 },
      reason: { type: "string" },
    },
    required: ["label", "confidence", "reason"],
    additionalProperties: false,
  }),
  mock: mockClassify,
});
