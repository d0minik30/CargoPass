/**
 * services/pane.ts
 *
 * What: which browser pane (?pane=operator | ?pane=driver) this page is, and the
 *       storage key for it. Framework-free so node --test can load it.
 */
import { PROJECT } from "../config/project.ts";

export type Pane = "operator" | "driver";

export function paneFromSearch(search: string): Pane {
  return new URLSearchParams(search).get("pane") === "driver" ? "driver" : "operator";
}

export function storageKey(pane: Pane, name: string): string {
  return `${PROJECT.slug}.${pane}.${name}`;
}

/** The driver side: the phone app (any OS but web), or the web presentation's ?pane=driver. */
export function isDriverMode(os: string, search: string): boolean {
  return os !== "web" || paneFromSearch(search) === "driver";
}
