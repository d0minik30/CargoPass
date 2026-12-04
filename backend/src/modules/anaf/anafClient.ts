/**
 * modules/anaf/anafClient.ts
 *
 * What: the one interface the rest of the backend uses to talk to ANAF e-Transport, and the
 *       factory that picks the implementation from ANAF_MODE.
 * Why:  the shipments module never knows whether it talks to the simulator or the real API.
 *       Response shapes copy docs/etransport/anaf-api/README.md (field names from the open-source
 *       client printesoi/e-factura-go; values are ours).
 */
import type { AppConfig } from "../../config/env";
import type { Db } from "../../db/database";
import { createSimulatedAnafClient } from "./simulatedAnafClient";

export interface AnafError {
  errorMessage: string;
}

/** `POST upload/ETRANSP/{cif}/2` */
export interface UploadResponse {
  dateResponse: string;
  ExecutionStatus: 0 | 1;
  index_incarcare?: number;
  UIT?: string;
  trace_id: string;
  ref_declarant?: string;
  errors?: AnafError[];
}

export type Stare = "ok" | "nok" | "in prelucrare" | "XML cu erori nepreluat de sistem";

/** `GET stareMesaj/{index_incarcare}` */
export interface StatusResponse {
  stare: Stare;
  dateResponse: string;
  ExecutionStatus: 0;
  trace_id: string;
  errors?: AnafError[];
}

/** One entry of `GET lista/{days}/{cif}`; fields absent from the XML are left out. */
export interface ListMessage {
  uit?: string;
  cod_decl: number;
  ref_decl?: string;
  sursa: string;
  id_incarcare: number;
  data_creare: string;
  stare: "OK" | "ERR";
  tip: string;
  tip_op?: number;
  data_transp?: string;
  pc_tara?: string;
  pc_cod?: string;
  pc_den?: string;
  tr_tara?: string;
  tr_cod?: string;
  tr_den?: string;
  nr_veh?: string;
  nr_rem1?: string;
  gr_tot_bruta?: number;
  gr_tot_neta?: number;
  val_tot?: number;
  nr_linii?: number;
  mesaje: { tip: "ERR" | "WARN" | "INFO"; mesaj: string }[];
}

export interface ListResponse {
  mesaje: ListMessage[];
  serial: string;
  cui: string;
  titlu: string;
  dateResponse: string;
  ExecutionStatus: 0;
  trace_id: string;
}

export interface AnafClient {
  readonly mode: "simulated" | "real";
  /** `cif` = declarant CUI without "RO". `ownerId` scopes the stored uploads to one user. */
  upload(xml: string, cif: string, ownerId: string): Promise<UploadResponse>;
  /** null when the index does not exist or belongs to someone else. */
  status(index: number, ownerId: string): Promise<StatusResponse | null>;
  /** `days` 1-60. */
  list(days: number, cif: string, ownerId: string): Promise<ListResponse>;
}

export function createAnafClient(config: AppConfig, db: Db): AnafClient {
  if (config.anafMode === "real") {
    throw new Error("ANAF_MODE=real is not configured: needs a qualified certificate. Use ANAF_MODE=simulated.");
  }
  return createSimulatedAnafClient(db);
}
