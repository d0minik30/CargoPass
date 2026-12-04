/**
 * security/redaction.ts
 *
 * What: removes personal data and secrets from text BEFORE the text is sent
 *       to the AI model, and lists which kinds of data were removed.
 * Why:  the AI provider may be a third party. It needs to understand the
 *       text, not to learn a person's email, phone, bank account,
 *       personal id number (CNP), IP address or a leaked password/API key.
 *
 * How:  a list of simple rules runs in a fixed order. Each rule replaces
 *       what it finds with a placeholder such as [REDACTED_EMAIL].
 *       When unsure, a rule redacts: losing a harmless word is acceptable,
 *       leaking a secret is not.
 *
 * Honest limit: pattern matching is best-effort. It cannot recognise names
 * or free-text secrets ("the code is blue horse"). Text that is secret as a
 * whole should not be sent to a third-party AI at all.
 */
import { isIPv6 } from "node:net";

export type RedactionType =
  | "api_key"
  | "card"
  | "cnp"
  | "credential"
  | "email"
  | "iban"
  | "ipv4"
  | "ipv6"
  | "jwt"
  | "phone"
  | "url_token";

export interface RedactionResult {
  /** The text that is safe to send to the AI. */
  text: string;
  /** Which kinds of data were removed (sorted, no duplicates). */
  types: RedactionType[];
}

/** A rule looks at one match and returns its replacement, or null to keep it. */
type Decide = (match: string) => string | null;

interface Rule {
  type: RedactionType;
  pattern: RegExp;
  /** Optional extra check. Without it every match is replaced. */
  decide?: Decide;
}

function placeholder(type: RedactionType): string {
  return `[REDACTED_${type.toUpperCase()}]`;
}

// ---------------------------------------------------------------------------
// Step 1: normalisation (defeats simple tricks used to hide data from regexes)
// ---------------------------------------------------------------------------

/**
 * - NFKC turns look-alike characters into plain ones, e.g. full-width
 *   digits "１２３" become "123".
 * - Invisible characters (zero-width space, soft hyphen, ...) are removed,
 *   so "jo<zero-width>hn@example.com" is still seen as an email.
 */
function normalise(text: string): string {
  return text.normalize("NFKC").replace(/[­​-‏⁠-⁤﻿]/g, "");
}

// ---------------------------------------------------------------------------
// Step 2: small validators used by some rules
// ---------------------------------------------------------------------------

function countDigits(text: string): number {
  return (text.match(/\d/g) ?? []).length;
}

/** A URL is redacted when it carries a login, a token or a long opaque id. */
function urlCarriesSecret(url: string): boolean {
  const hasLogin = /^[a-z]+:\/\/[^/?#\s]*@/i.test(url);
  const hasSensitiveParam =
    /[?&#;][\w.-]*(?:token|key|secret|sig|signature|password|passwd|pwd|auth|session|sid|code|otp|credential)[\w.-]*=/i.test(url);
  const hasLongParamValue = /[?&#][^=&#\s]*=[A-Za-z0-9%._~+/-]{20,}/.test(url);
  const hasLongPathPart = /\/[A-Za-z0-9_-]{32,}(?:[/?#]|$)/.test(url);
  return hasLogin || hasSensitiveParam || hasLongParamValue || hasLongPathPart;
}

/** Official IBAN check: move 4 chars to the end, letters -> numbers, mod 97 = 1. */
function ibanChecksumIsValid(compactIban: string): boolean {
  const rearranged = compactIban.slice(4) + compactIban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const value = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55); // A=10 ... Z=35
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/**
 * The IBAN pattern can swallow a short word that follows the IBAN
 * ("...0000 and"). So we try the full match first, then shorter versions
 * cut at each space, and redact the first one with a valid checksum.
 */
function redactIban(match: string): string | null {
  const cutPoints = [match.length];
  for (let i = match.length - 1; i > 0; i--) {
    if (match[i] === " " || match[i] === "-") cutPoints.push(i);
  }
  for (const end of cutPoints) {
    const compact = match.slice(0, end).replace(/[ -]/g, "").toUpperCase();
    if (compact.length >= 15 && compact.length <= 34 && ibanChecksumIsValid(compact)) {
      return placeholder("iban") + match.slice(end);
    }
  }
  // No valid checksum: possibly a mistyped IBAN. Redact if it is mostly digits.
  return countDigits(match) >= 10 ? placeholder("iban") : null;
}

/** Luhn check used by payment cards. */
function luhnIsValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let value = Number(digits[i]);
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Dates like 2026-11-16 or 16.11.2026 look like phone numbers; keep them. */
function startsWithDate(text: string): boolean {
  return /^\d{4}-\d{2}-\d{2}/.test(text) || /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(text);
}

// ---------------------------------------------------------------------------
// Step 3: the rules. ORDER MATTERS: specific things first, generic last.
// ---------------------------------------------------------------------------

const OCTET = "(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)";
/** Security people write "defanged" IPs like 10[.]0[.]0[.]1 - catch those too. */
const IP_DOT = "(?:\\.|\\[\\.\\]|\\(\\.\\)|\\[dot\\]|\\(dot\\))";
/** "@", "(at)", "[at]" and ".", "(dot)", "[.]" - common email obfuscations. */
const EMAIL_AT = "(?:@|\\s*[\\[({]\\s*at\\s*[\\])}]\\s*)";
const EMAIL_DOT = "(?:\\.|\\s*[\\[({]\\s*(?:dot|\\.)\\s*[\\])}]\\s*)";

const RULES: Rule[] = [
  // Private key blocks (PEM).
  {
    type: "api_key",
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  },
  // JSON Web Tokens: header and payload both start with "eyJ".
  {
    type: "jwt",
    pattern: /\beyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}(?:\.[A-Za-z0-9_-]*)?/g,
  },
  // URLs that contain a login, token or long opaque id. Plain URLs are kept
  // because the domain of a link is often what the text is about.
  {
    type: "url_token",
    pattern: /\b(?:https?|hxxps?|ftp):\/\/[^\s<>"'`)\]]+/gi,
    decide: (url) => (urlCarriesSecret(url) ? placeholder("url_token") : null),
  },
  // Email addresses, including "john (at) example (dot) com".
  {
    type: "email",
    pattern: new RegExp(`[A-Za-z0-9._%+-]+${EMAIL_AT}[A-Za-z0-9-]+(?:${EMAIL_DOT}[A-Za-z0-9-]+)+`, "gi"),
  },
  // Well-known API key shapes (Anthropic/OpenAI, AWS, GitHub, Slack, Google).
  { type: "api_key", pattern: /\bsk-[A-Za-z0-9_-]{16,}/g },
  { type: "api_key", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { type: "api_key", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g },
  { type: "api_key", pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { type: "api_key", pattern: /\bAIza[0-9A-Za-z_-]{35}/g },
  { type: "api_key", pattern: /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{16,}/gi },
  // "password: hunter2", "parola este abc", "api_key=..." -> keep the label,
  // hide the value. ("parola" is Romanian for password.)
  {
    type: "credential",
    pattern: /\b(?:pass(?:word|wd)?|pwd|parola|secret|token|api[ _-]?key|access[ _-]?key|pin)\b\s*(?:is|este|[:=])\s*\S+/gi,
    decide: (match) => {
      const valueStart = match.search(/\S+$/);
      const value = match.slice(valueStart);
      if (value.startsWith("[REDACTED_")) return null; // already handled by an earlier rule
      return match.slice(0, valueStart) + placeholder("credential");
    },
  },
  // Any other long random-looking string (letters AND digits, 32+ chars).
  {
    type: "api_key",
    pattern: /\b[A-Za-z0-9+/_-]{32,}={0,2}/g,
    decide: (match) => (/\d/.test(match) && /[A-Za-z]/.test(match) ? placeholder("api_key") : null),
  },
  // IBAN bank accounts, with or without spaces, any letter case.
  {
    type: "iban",
    pattern: /\b[A-Za-z]{2}\d{2}(?:[ -]?[A-Za-z0-9]{4}){2,7}(?:[ -]?[A-Za-z0-9]{1,3})?\b/g,
    decide: redactIban,
  },
  // IPv6: collect candidates, then let Node's own parser decide.
  {
    type: "ipv6",
    pattern: /(?<![A-Za-z0-9:.])[0-9A-Fa-f:]{3,45}(?![A-Za-z0-9:])/g,
    decide: (match) => (match.split(":").length >= 3 && /[0-9A-Fa-f]/.test(match) && isIPv6(match) ? placeholder("ipv6") : null),
  },
  // IPv4, including defanged forms.
  {
    type: "ipv4",
    pattern: new RegExp(`(?<![\\d.])${OCTET}(?:${IP_DOT}${OCTET}){3}(?!\\d|\\.\\d)`, "gi"),
  },
  // Payment card numbers: 13-19 digits that pass the Luhn check.
  {
    type: "card",
    pattern: /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g,
    decide: (match) => (luhnIsValid(match.replace(/[ -]/g, "")) ? placeholder("card") : null),
  },
  // Romanian CNP: 13 digits, first digit 1-9. Separators between digits are
  // tolerated so "1 960101 123456" is caught as well.
  {
    type: "cnp",
    pattern: /(?<!\d)[1-9](?:[ .-]?\d){12}(?!\d)/g,
  },
  // Phone numbers: 9-15 digits with optional +, spaces, dots, dashes, brackets.
  {
    type: "phone",
    pattern: /(?<![\w.])(?:\+|00)?\(?\d{1,4}\)?(?:[ .\-/]?\(?\d{2,4}\)?){2,5}(?!\w)/g,
    decide: (match) => {
      const digits = countDigits(match);
      if (digits < 9 || digits > 15 || startsWithDate(match)) return null;
      return placeholder("phone");
    },
  },
];

// ---------------------------------------------------------------------------
// Public function
// ---------------------------------------------------------------------------

/** Returns a redacted copy of `input` plus the list of redaction types used. */
export function redactSensitiveData(input: string): RedactionResult {
  let text = normalise(input);
  const used = new Set<RedactionType>();

  for (const rule of RULES) {
    text = text.replace(rule.pattern, (match) => {
      const replacement = rule.decide ? rule.decide(match) : placeholder(rule.type);
      if (replacement === null) return match;
      used.add(rule.type);
      return replacement;
    });
  }

  return { text, types: [...used].sort() };
}
