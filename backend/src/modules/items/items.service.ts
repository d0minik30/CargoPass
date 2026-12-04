/**
 * modules/items/items.service.ts
 *
 * What: create, list, read, update and delete items.
 * Why:  the OWNERSHIP rule lives here and nowhere else: a user can only
 *       ever touch their own items; admins can see and change all of them
 *       (`canAccess`). Someone else's item answers exactly like a missing
 *       one (404), so ids cannot be probed.
 */
import { randomUUID } from "node:crypto";
import type { AppContext } from "../../context";
import {
  deleteItem,
  findItemByClientRequestId,
  findItemById,
  insertItem,
  listItems,
  updateItem,
  type ItemRow,
} from "../../db/items.repo";
import type { AuthUser } from "../../middleware/authGuard";
import { notFound } from "../../middleware/errors";
import type { CreateItemInput, UpdateItemInput } from "./items.schema";

export interface ItemDto {
  id: string;
  ownerId: string;
  title: string;
  status: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_STATUS = "open";

/** THE ownership rule. Every access to a single item goes through this. */
function canAccess(user: AuthUser, item: ItemRow): boolean {
  return user.role === "admin" || item.ownerId === user.id;
}

function toDto(row: ItemRow): ItemDto {
  return {
    id: row.id,
    ownerId: row.ownerId,
    title: row.title,
    status: row.status,
    data: JSON.parse(row.data) as Record<string, unknown>,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Loads an item the user may access, or throws 404. */
function loadAccessible(ctx: AppContext, user: AuthUser, id: string): ItemRow {
  const row = findItemById(ctx.db, id);
  if (!row || !canAccess(user, row)) throw notFound();
  return row;
}

export function createItem(ctx: AppContext, user: AuthUser, input: CreateItemInput): { item: ItemDto; created: boolean } {
  // Idempotent create: the same clientRequestId from the same user returns
  // the item stored the first time instead of a duplicate.
  if (input.clientRequestId) {
    const existing = findItemByClientRequestId(ctx.db, user.id, input.clientRequestId);
    if (existing) return { item: toDto(existing), created: false };
  }

  const id = randomUUID();
  insertItem(ctx.db, {
    id,
    ownerId: user.id,
    title: input.title,
    status: input.status ?? DEFAULT_STATUS,
    data: JSON.stringify(input.data ?? {}),
    clientRequestId: input.clientRequestId ?? null,
    createdAt: new Date().toISOString(),
  });
  return { item: toDto(findItemById(ctx.db, id)!), created: true };
}

/** Users get only their own items; admins get all. */
export function listItemsFor(ctx: AppContext, user: AuthUser, limit: number, offset: number): ItemDto[] {
  const ownerId = user.role === "admin" ? undefined : user.id;
  return listItems(ctx.db, { ownerId, limit, offset }).map(toDto);
}

export function getItem(ctx: AppContext, user: AuthUser, id: string): ItemDto {
  return toDto(loadAccessible(ctx, user, id));
}

export function changeItem(ctx: AppContext, user: AuthUser, id: string, input: UpdateItemInput): ItemDto {
  const row = loadAccessible(ctx, user, id);
  updateItem(ctx.db, row.id, {
    title: input.title ?? row.title,
    status: input.status ?? row.status,
    data: input.data !== undefined ? JSON.stringify(input.data) : row.data,
    updatedAt: new Date().toISOString(),
  });
  return toDto(findItemById(ctx.db, row.id)!);
}

export function removeItem(ctx: AppContext, user: AuthUser, id: string): void {
  const row = loadAccessible(ctx, user, id);
  deleteItem(ctx.db, row.id);
}
