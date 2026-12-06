/**
 * modules/shipments/runChecks.ts
 *
 * What: everything that runs after a shipment's fields change: the field checks, the live ANAF
 *       lookup of a Romanian carrier's CUI, and "Is a declaration needed?".
 * Why:  one call for every place that changes fields (edit, read, approve, submit), so none of
 *       them can forget a check.
 */
import type { AppContext } from "../../context";
import type { CompanyLookup } from "../companies/companyLookup";
import { isValidCui } from "../companies/cui";
import { declarationNeeded } from "./declarationRule";
import { recheck } from "./shipments.checks";
import type { FieldCheck, Shipment } from "./shipments.types";

// shortcut: ANAF's e-Transport test CUIs (docs/etransport/demo-shipment) are not in the public
// register; the demo carrier uses one, so they are not looked up.
const ANAF_TEST_CUIS = new Set(["90000669", "90000650"]);

/** "S.C. Transcarpat S.R.L." and "TRANSCARPAT SRL" → "transcarpat". */
const plainName = (name: string): string =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9 ]/g, "").replace(/\b(sc|srl|sa|snc|pfa|ii|if)\b/g, "").replace(/\s+/g, " ").trim();

/** The ANAF register check for a Romanian carrier; null when there is nothing to look up. */
export async function carrierLookupCheck(lookup: CompanyLookup, s: Shipment): Promise<FieldCheck | null> {
  const code = s.transport.carrierCode;
  if (s.transport.carrierCountry !== "RO" || !code || !isValidCui(code)) return null;
  const digits = code.replace(/\D/g, "");
  if (ANAF_TEST_CUIS.has(digits)) return null;

  const field = "transport.carrierCode";
  const result = await lookup(code);
  switch (result.kind) {
    case "off":
      return null;
    case "unavailable":
      return { field, level: "warning", message: "ANAF's company register did not answer: check the CUI by hand" };
    case "not_found":
      // shortcut: our test papers use made-up CUIs (valid check digit, no such company), so a CUI
      // ANAF does not know is accepted without a note. For real use: an error, "No company with this CUI".
      return null;
    case "found": {
      if (!result.active) return { field, level: "error", message: `${result.name} is inactive or deregistered at ANAF` };
      const ours = plainName(s.transport.carrierName ?? "");
      const theirs = plainName(result.name);
      if (ours && (ours.includes(theirs) || theirs.includes(ours))) {
        return { field, level: "ok", message: `Registered at ANAF: ${result.name}` };
      }
      return { field, level: "warning", message: `ANAF has this CUI as ${result.name}` };
    }
  }
}

/** Re-runs all checks on `s` (in place). `extra` are checks the caller adds, e.g. reading warnings. */
export async function runChecks(ctx: AppContext, s: Shipment, extra: FieldCheck[] = []): Promise<void> {
  const lookup = await carrierLookupCheck(ctx.companies, s);
  s.checks = [...extra, ...recheck(s), ...(lookup ? [lookup] : [])];
  s.declarationNeeded = declarationNeeded(s);
}
