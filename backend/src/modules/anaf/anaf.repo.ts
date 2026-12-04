/**
 * modules/anaf/anaf.repo.ts: SQL for the simulator's stored uploads (table anaf_uploads).
 */
import type { Db } from "../../db/database";

/** ANAF-looking upload indexes start above this number. */
const FIRST_INDEX = 5_000_000_000;

export interface AnafUploadRow {
  idx: number;
  owner_id: string;
  cif: string;
  xml: string;
  kind: string | null;
  state: string;
  uit: string | null;
  errors: string; // JSON array of error messages
  summary: string; // JSON object of lista fields
  created_at: string;
}

export function insertUpload(db: Db, row: Omit<AnafUploadRow, "idx">): number {
  const result = db
    .prepare(
      `INSERT INTO anaf_uploads (idx, owner_id, cif, xml, kind, state, uit, errors, summary, created_at)
       VALUES ((SELECT COALESCE(MAX(idx), ?) + 1 FROM anaf_uploads), ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING idx`,
    )
    .get(FIRST_INDEX, row.owner_id, row.cif, row.xml, row.kind, row.state, row.uit, row.errors, row.summary, row.created_at) as {
    idx: number;
  };
  return result.idx;
}

export function findUpload(db: Db, idx: number, ownerId: string): AnafUploadRow | undefined {
  return db.prepare("SELECT * FROM anaf_uploads WHERE idx = ? AND owner_id = ?").get(idx, ownerId) as
    | AnafUploadRow
    | undefined;
}

export function listUploads(db: Db, ownerId: string, cif: string, sinceIso: string): AnafUploadRow[] {
  return db
    .prepare("SELECT * FROM anaf_uploads WHERE owner_id = ? AND cif = ? AND created_at >= ? ORDER BY idx DESC")
    .all(ownerId, cif, sinceIso) as AnafUploadRow[];
}
