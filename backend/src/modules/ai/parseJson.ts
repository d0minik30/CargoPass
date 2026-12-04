/**
 * modules/ai/parseJson.ts
 *
 * What: pulls one JSON object out of a model's raw answer.
 * Why:  small local models often wrap the JSON in ``` fences, add a
 *       sentence before or after it, or think out loud in <think> tags.
 *       We accept those answers instead of wasting a retry. What we get is
 *       still UNTRUSTED and goes through zod validation afterwards.
 */

/** Removes <think>...</think> blocks that reasoning models print first. */
function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "");
}

/** Returns the content of the first ```json ... ``` (or ``` ... ```) fence. */
function fenceContent(text: string): string | null {
  const match = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  return match ? match[1]!.trim() : null;
}

/**
 * Finds the first balanced {...} block, respecting strings, so a "}" inside
 * a string value does not end the object early.
 */
function firstObjectBlock(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

function tryParse(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Returns the parsed object, or undefined when no JSON object can be found. */
export function extractJsonObject(raw: string): Record<string, unknown> | undefined {
  const text = stripThinking(raw).trim();
  for (const candidate of [text, fenceContent(text), firstObjectBlock(text)]) {
    const value = tryParse(candidate);
    if (value !== null && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  }
  return undefined;
}
