/**
 * modules/anaf/simulatedAnafClient.ts
 *
 * What: a local stand-in for ANAF e-Transport. Same calls and JSON as the real API
 *       (see anafClient.ts), no certificate needed.
 *       upload  → XSD + Schematron (validator.ts) → store → index_incarcare (+ UIT when valid)
 *       status  → "in prelucrare" for `processingMs`, then ok / nok / XML cu erori nepreluat de sistem
 *       list    → the caller's stored uploads for a CIF
 * Why:  the demo can "send to ANAF"; the final answer is decided at upload, the delay only imitates ANAF.
 */
import { randomUUID } from "node:crypto";
import SaxonJS from "saxon-js";
import type { Db } from "../../db/database";
import { findUpload, insertUpload, listUploads, type AnafUploadRow } from "./anaf.repo";
import type { AnafClient, ListMessage, Stare, StatusResponse, UploadResponse } from "./anafClient";
import { generateUit } from "./uit";
import { validateDeclaration } from "./validator";

const CIF_PATTERN = /^\d{2,10}$/;
/** Message types that get a UIT of their own; confirmare / modifVehicul / stergere refer to an existing one. */
const ISSUES_UIT = new Set(["notificare", "corectie"]);

export interface SimulatorOptions {
  /** How long a fresh upload stays "in prelucrare" (default 2000 ms). */
  processingMs?: number;
  /** Clock, injectable for tests. */
  now?: () => number;
}

/** yyyyMMddHHmm in local time (format guessed from e-Factura, see anaf-api/README.md). */
function dateResponse(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Summary fields for `lista`, read from the stored XML (namespace-agnostic XPath). */
const SUMMARY_XPATH = `
  let $d := parse-xml($xml), $n := $d//*:notificare, $b := $n/*:bunuriTransportate,
      $p := $n/*:partenerComercial, $t := $n/*:dateTransport
  return map {
    'cod_decl': string($d/*/@codDeclarant), 'ref_decl': string($d/*/@refDeclarant),
    'tip_op': string($n/@codTipOperatiune), 'data_transp': string($t/@dataTransport),
    'pc_tara': string($p/@codTara), 'pc_cod': string($p/@cod), 'pc_den': string($p/@denumire),
    'tr_tara': string($t/@codTaraOrgTransport), 'tr_cod': string($t/@codOrgTransport),
    'tr_den': string($t/@denumireOrgTransport), 'nr_veh': string($t/@nrVehicul), 'nr_rem1': string($t/@nrRemorca1),
    'gr_tot_bruta': string(sum($b/@greutateBruta ! number(.))), 'gr_tot_neta': string(sum($b/@greutateNeta ! number(.))),
    'val_tot': string(sum($b/@valoareLeiFaraTva ! number(.))), 'nr_linii': string(count($b))
  }`;
const NUMERIC = new Set(["cod_decl", "tip_op", "gr_tot_bruta", "gr_tot_neta", "val_tot", "nr_linii"]);

/** Works out the lista fields once, at upload, so lista never parses stored XML. */
function summaryFields(xml: string, kind: string | null): Record<string, string | number> {
  let fields: Record<string, string>;
  try {
    fields = SaxonJS.XPath.evaluate(SUMMARY_XPATH, null, { params: { xml } }) as Record<string, string>;
  } catch {
    return {};
  }
  const out: Record<string, string | number> = {};
  const isNotificare = kind === "notificare" || kind === "corectie";
  for (const [key, value] of Object.entries(fields)) {
    if (value === "" || (!isNotificare && key !== "cod_decl" && key !== "ref_decl")) continue;
    out[key] = NUMERIC.has(key) ? Number(value) : value;
  }
  return out;
}

function summarize(row: AnafUploadRow): ListMessage {
  const fields = JSON.parse(row.summary) as Partial<ListMessage>;
  const errors = JSON.parse(row.errors) as string[];
  return {
    ...fields,
    cod_decl: fields.cod_decl || Number(row.cif),
    ...(row.uit ? { uit: row.uit } : {}),
    sursa: "SIMULATOR",
    id_incarcare: row.idx,
    data_creare: dateResponse(Date.parse(row.created_at)),
    stare: row.state === "ok" ? "OK" : "ERR",
    tip: (row.kind ?? "necunoscut").toUpperCase(),
    mesaje: errors.map((mesaj) => ({ tip: "ERR" as const, mesaj })),
  };
}

export function createSimulatedAnafClient(db: Db, options: SimulatorOptions = {}): AnafClient {
  const processingMs = options.processingMs ?? 2000;
  const now = options.now ?? Date.now;

  return {
    mode: "simulated",

    async upload(xml, cif, ownerId): Promise<UploadResponse> {
      if (!CIF_PATTERN.test(cif)) throw new Error("cif must be the CUI without RO: 2-10 digits");
      const at = now();
      const base = { dateResponse: dateResponse(at), trace_id: randomUUID() };
      const result = await validateDeclaration(xml);
      if (!result.wellFormed) {
        return { ...base, ExecutionStatus: 1, errors: result.schemaErrors.map((errorMessage) => ({ errorMessage })) };
      }

      const errors = result.schemaErrors.length > 0 ? result.schemaErrors : result.ruleErrors;
      const state: Stare =
        result.schemaErrors.length > 0 ? "XML cu erori nepreluat de sistem" : errors.length > 0 ? "nok" : "ok";
      const uit = state === "ok" && result.kind && ISSUES_UIT.has(result.kind) ? generateUit() : null;
      const refDeclarant = /<(?:\w+:)?eTransport\b[^>]*\brefDeclarant="([^"]*)"/.exec(xml)?.[1];

      const index = insertUpload(db, {
        owner_id: ownerId,
        cif,
        xml,
        kind: result.kind,
        state,
        uit,
        errors: JSON.stringify(errors),
        summary: JSON.stringify(summaryFields(xml, result.kind)),
        created_at: new Date(at).toISOString(),
      });
      return {
        ...base,
        ExecutionStatus: 0,
        index_incarcare: index,
        ...(uit ? { UIT: uit } : {}),
        ...(refDeclarant ? { ref_declarant: refDeclarant } : {}),
      };
    },

    async status(index, ownerId): Promise<StatusResponse | null> {
      const row = findUpload(db, index, ownerId);
      if (!row) return null;
      const at = now();
      const base = { dateResponse: dateResponse(at), ExecutionStatus: 0 as const, trace_id: randomUUID() };
      if (at < Date.parse(row.created_at) + processingMs) return { ...base, stare: "in prelucrare" };
      const errors = JSON.parse(row.errors) as string[];
      return {
        ...base,
        stare: row.state as Stare,
        ...(errors.length > 0 ? { errors: errors.map((errorMessage) => ({ errorMessage })) } : {}),
      };
    },

    async list(days, cif, ownerId) {
      const at = now();
      const since = new Date(at - days * 86_400_000).toISOString();
      return {
        mesaje: listUploads(db, ownerId, cif, since).map(summarize),
        serial: randomUUID(),
        cui: cif,
        titlu: `Lista mesaje din ultimele ${days} zile (simulator)`,
        dateResponse: dateResponse(at),
        ExecutionStatus: 0,
        trace_id: randomUUID(),
      };
    },
  };
}
