/**
 * db/items.repo.ts
 *
 * What: all SQL that touches the `items` table.
 * Why:  this layer only moves rows in and out, always with `?` placeholders.
 *       Rules (who may see what) live in the service, not here.
 *       `data` is stored as a JSON string; the service parses it.
 */
import type { Db } from "./database";

export interface ItemRow {
  id: string;
  ownerId: string;
  title: string;
  status: string;
  /** JSON text of an object. */
  data: string;
  clientRequestId: string | null;
  createdAt: string;
  updatedAt: string;
}

const SELECT_ITEM = `
  SELECT id, owner_id AS ownerId, title, status, data,
         client_request_id AS clientRequestId,
         created_at AS createdAt, updated_at AS updatedAt
  FROM items`;

export type NewItemRow = Omit<ItemRow, "updatedAt">;

export function insertItem(db: Db, row: NewItemRow): void {
  db.prepare(
    `INSERT INTO items (id, owner_id, title, status, data, client_request_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(row.id, row.ownerId, row.title, row.status, row.data, row.clientRequestId, row.createdAt, row.createdAt);
}

export function findItemById(db: Db, id: string): ItemRow | undefined {
  return db.prepare(`${SELECT_ITEM} WHERE id = ?`).get(id) as ItemRow | undefined;
}

export function findItemByClientRequestId(db: Db, ownerId: string, clientRequestId: string): ItemRow | undefined {
  return db
    .prepare(`${SELECT_ITEM} WHERE owner_id = ? AND client_request_id = ?`)
    .get(ownerId, clientRequestId) as ItemRow | undefined;
}

/** `ownerId` undefined = all items (admin). Newest first. */
export function listItems(db: Db, options: { ownerId?: string; limit: number; offset: number }): ItemRow[] {
  if (options.ownerId !== undefined) {
    return db
      .prepare(`${SELECT_ITEM} WHERE owner_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(options.ownerId, options.limit, options.offset) as ItemRow[];
  }
  return db.prepare(`${SELECT_ITEM} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(options.limit, options.offset) as ItemRow[];
}

/** Writes the editable fields back. The service passes the merged values. */
export function updateItem(db: Db, id: string, fields: Pick<ItemRow, "title" | "status" | "data" | "updatedAt">): void {
  db.prepare(`UPDATE items SET title = ?, status = ?, data = ?, updated_at = ? WHERE id = ?`).run(
    fields.title,
    fields.status,
    fields.data,
    fields.updatedAt,
    id,
  );
}

export function deleteItem(db: Db, id: string): void {
  db.prepare(`DELETE FROM items WHERE id = ?`).run(id);
}
