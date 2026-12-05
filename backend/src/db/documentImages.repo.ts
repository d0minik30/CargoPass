/**
 * db/documentImages.repo.ts
 *
 * What: all SQL for the `document_images` table (document photos as BLOBs).
 * Why:  photos live in SQLite next to their shipment: no file paths, nothing to clean up by hand.
 */
import type { Db } from "./database";

export interface DocumentImage {
  mediaType: string;
  data: Buffer;
}

export function insertDocumentImage(db: Db, documentId: string, shipmentId: string, image: DocumentImage): void {
  db.prepare(`INSERT INTO document_images (document_id, shipment_id, media_type, data, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    documentId,
    shipmentId,
    image.mediaType,
    image.data,
    new Date().toISOString(),
  );
}

/** Only the photo of that document of that shipment. */
export function findDocumentImage(db: Db, shipmentId: string, documentId: string): DocumentImage | undefined {
  return db
    .prepare(`SELECT media_type AS mediaType, data FROM document_images WHERE shipment_id = ? AND document_id = ?`)
    .get(shipmentId, documentId) as DocumentImage | undefined;
}

/** Removes the stored file of that document of that shipment (nothing to do when there is none). */
export function deleteDocumentImage(db: Db, shipmentId: string, documentId: string): void {
  db.prepare(`DELETE FROM document_images WHERE shipment_id = ? AND document_id = ?`).run(shipmentId, documentId);
}
