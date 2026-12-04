/**
 * modules/anaf/validator.ts
 *
 * What: checks an e-Transport v2 XML exactly as ANAF's published files do:
 *       1. the official XSD (xmllint compiled to WebAssembly);
 *       2. the official Schematron business rules, compiled once to rules/schematron.sef.json
 *          by scripts/build-schematron.mjs and run with SaxonJS.
 * Why:  plain, deterministic code; the error texts are ANAF's own Schematron messages.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import SaxonJS from "saxon-js";
import { validateXML } from "xmllint-wasm";

export type DeclarationKind = "notificare" | "corectie" | "confirmare" | "modifVehicul" | "stergere";

export interface ValidationResult {
  /** False when the text is not XML at all (xmllint parser errors). */
  wellFormed: boolean;
  /** XSD errors (xmllint text). When present, the business rules are not run. */
  schemaErrors: string[];
  /** Failed Schematron rules as "[RULE-ID]-message", ANAF's own text. */
  ruleErrors: string[];
  /** What the XML is, from ANAF's own BT-TY reports; null when unknown. */
  kind: DeclarationKind | null;
}

// Read once at startup: a missing file stops the server instead of failing the first upload.
const RULES_DIR = join(__dirname, "rules");
const XSD = readFileSync(join(RULES_DIR, "schema_ETR_v2_20230126.xsd"), "utf8");
/** Parsed once: SaxonJS would otherwise re-read the ~1 MB compiled rules on every upload. */
const SEF: unknown = JSON.parse(readFileSync(join(RULES_DIR, "schematron.sef.json"), "utf8"));

/** ANAF's report ids that say which message type the XML is. */
const KIND_REPORTS: Record<string, DeclarationKind> = {
  "BT-TY-001": "notificare",
  "BT-TY-002": "corectie",
  "BT-TY-003": "confirmare",
  "BT-TY-004": "stergere",
  "BT-TY-200": "modifVehicul",
};

const SVRL = "http://purl.oclc.org/dsdl/svrl";

export async function validateDeclaration(xml: string): Promise<ValidationResult> {
  // e-Transport XML never needs a DTD; refusing it rules out entity tricks in every later parser.
  if (/<!DOCTYPE/i.test(xml)) {
    return { wellFormed: false, schemaErrors: ["DOCTYPE is not allowed in an e-Transport declaration."], ruleErrors: [], kind: null };
  }
  const xsd = await validateXML({
    xml: [{ fileName: "declaratie.xml", contents: xml }],
    schema: [{ fileName: "schema_ETR_v2.xsd", contents: XSD }],
  });
  if (!xsd.valid) {
    return {
      wellFormed: !xsd.errors.some((e) => /parser error|namespace error/.test(e.rawMessage)),
      schemaErrors: xsd.errors.map((e) => e.message.trim()),
      ruleErrors: [],
      kind: null,
    };
  }

  const svrl = SaxonJS.transform({ stylesheetInternal: SEF, sourceText: xml, destination: "document" }, "sync")
    .principalResult;
  const findings = SaxonJS.XPath.evaluate(
    "//(svrl:failed-assert | svrl:successful-report) ! map { 'id': string(@id), 'flag': string(@flag), 'text': normalize-space(svrl:text) }",
    svrl,
    { namespaceContext: { svrl: SVRL }, resultForm: "array" },
  ) as { id: string; flag: string; text: string }[];

  let kind: DeclarationKind | null = null;
  const ruleErrors: string[] = [];
  for (const f of findings) {
    const reportKind = KIND_REPORTS[f.id];
    if (reportKind) {
      if (kind !== "corectie") kind = reportKind; // a corectie is also reported as a notificare
    } else if (f.flag !== "warning") {
      ruleErrors.push(f.text);
    }
  }
  return { wellFormed: true, schemaErrors: [], ruleErrors, kind };
}
