/**
 * services/items.ts
 *
 * What: typed list / create / get / update / delete for /items.
 * Why:  the generic example entity. On theme day rename this file and the
 *       Item type together with the backend module.
 */
import * as Crypto from "expo-crypto";
import type { Item, ItemChanges, NewItemInput } from "../types";
import { apiRequest } from "./apiClient";

/** Own items for users, all items for admins. Newest first. */
export async function listItems(limit = 100, offset = 0): Promise<Item[]> {
  return (await apiRequest<{ items: Item[] }>("GET", `/items?limit=${limit}&offset=${offset}`)).items;
}

export async function getItem(id: string): Promise<Item> {
  return (await apiRequest<{ item: Item }>("GET", `/items/${encodeURIComponent(id)}`)).item;
}

/**
 * A random clientRequestId makes the create safe to retry: if the first
 * request reached the server but the answer got lost, the server returns
 * the same item instead of creating a duplicate.
 */
export async function createItem(input: NewItemInput, clientRequestId: string = Crypto.randomUUID()): Promise<Item> {
  return (await apiRequest<{ item: Item }>("POST", "/items", { body: { ...input, clientRequestId } })).item;
}

export async function updateItem(id: string, changes: ItemChanges): Promise<Item> {
  return (await apiRequest<{ item: Item }>("PATCH", `/items/${encodeURIComponent(id)}`, { body: changes })).item;
}

export async function deleteItem(id: string): Promise<void> {
  await apiRequest<void>("DELETE", `/items/${encodeURIComponent(id)}`);
}
