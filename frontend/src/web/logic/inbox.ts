/**
 * web/logic/inbox.ts
 *
 * What: turns the shipment list into the Inbox: what needs the operator, and what runs on its own.
 * Why:  one pure place for the rules (spec §5.3) so the screen and "Approve all" agree.
 */
import type { Shipment } from "../../types";
import { uitValidity } from "../../utils/uitValidity.ts";
import { paperSource } from "./sources.ts";
import { webEn, type WebStrings } from "../i18n/strings.ts";

export type InboxKind = "papers" | "fix" | "check" | "clean" | "expiring" | "delivered" | "truck";
/** `at`: the shipment's last change (ISO), for sorting and the card's time tag. */
export interface InboxCard { kind: InboxKind; shipmentIds: string[]; title: string; reason: string; at: string }
type DriverName = (id: string) => string | undefined;

/** "Needs you" columns, left to right: papers first, a truck may be waiting at loading for its UIT. */
export const COLUMNS = [
  { id: "papers", kinds: ["papers"] },
  { id: "fix", kinds: ["fix", "check"] },
  { id: "road", kinds: ["truck", "delivered", "expiring"] },
  { id: "ready", kinds: ["clean"] },
] as const satisfies readonly { id: string; kinds: readonly InboxKind[] }[];
export type ColumnId = (typeof COLUMNS)[number]["id"];
const title = (s: Shipment) => s.partner.name ?? s.id;

/** The newest audit entry, else when the shipment was made. */
export const lastChange = (s: Shipment): string => s.audit.reduce((newest, e) => (e.at > newest ? e.at : newest), s.createdAt);

/** Cards per column, newest change on top. */
export function inboxColumns(cards: InboxCard[]): Record<ColumnId, InboxCard[]> {
  const byNewest = [...cards].sort((a, b) => b.at.localeCompare(a.at));
  return Object.fromEntries(COLUMNS.map((c) => [c.id, byNewest.filter((card) => (c.kinds as readonly InboxKind[]).includes(card.kind))])) as Record<ColumnId, InboxCard[]>;
}

const MONTHS = ["ian.", "feb.", "mar.", "apr.", "mai", "iun.", "iul.", "aug.", "sept.", "oct.", "nov.", "dec."];
const MONTHS_EN = ["jan.", "feb.", "mar.", "apr.", "may", "jun.", "jul.", "aug.", "sept.", "oct.", "nov.", "dec."];
const pad = (n: number) => String(n).padStart(2, "0");

/** "18:23" today, "4 dec., 18:23" on other days (local time). */
export function timeTag(at: string, now: Date = new Date(), lang: "en" | "ro" = "en"): string {
  const d = new Date(at);
  const clock = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === now.toDateString()) return clock;
  return `${d.getDate()} ${(lang === "ro" ? MONTHS : MONTHS_EN)[d.getMonth()]}, ${clock}`;
}

/** Ready to approve and send with one tap: nothing to look at. Approved (`ready`) ones only wait to be sent. */
export function isClean(s: Shipment): boolean {
  const passed = s.status === "ready" ? s.checks.every((c) => c.level !== "error") : s.status === "needs_review" && s.checks.every((c) => c.level === "ok");
  if (s.status === "ready" && !needsUit(s)) return false; // nothing to send: already on the driver's phone
  return passed && !!s.transport.plate && !!s.driverId;
}

/** "No UIT needed" is only an explicit `required: false`; null (not read yet) still needs one. */
export const needsUit = (s: Shipment): boolean => s.declarationNeeded?.required !== false;


function uitState(s: Shipment, now: Date) {
  if (s.status !== "declared" || !s.uitStartDate || !s.uitValidityDays) return null;
  return uitValidity(s.uitStartDate, s.uitValidityDays, now);
}

/** A draft the driver started ("Send papers"), with or without photos yet. */
const isDriverDraft = (s: Shipment) =>
  s.status === "draft" && (!!s.fromDriver || s.documents.some((d) => ["driver_loading", "driver_road"].includes(paperSource(d))));

function cardsFor(s: Shipment, now: Date, driverName: DriverName | undefined, t: WebStrings["cards"]): InboxCard[] {
  const cards: InboxCard[] = [];
  const at = lastChange(s);
  const card = (kind: InboxKind, reason: string) => cards.push({ kind, shipmentIds: [s.id], title: title(s), reason, at });
  const fromDriver = s.documents.filter((d) => ["driver_loading", "driver_road"].includes(paperSource(d))).length;
  if (isDriverDraft(s)) {
    const who = s.driverId ? driverName?.(s.driverId) : undefined;
    // Only the driver and the plate are known before Read documents; the company comes after.
    const heading = [who, s.transport.plate].filter(Boolean).join(" · ") || t.newPapers;
    // Read on their own once the phone sent them all: the operator opens them only when that fails.
    const reason = s.autoRead?.state === "reading" ? t.readingPapers
      : s.autoRead?.state === "failed" ? t.readingFailed(s.autoRead.message)
      : fromDriver ? t.photos(fromDriver) : t.waitingForPhotos;
    cards.push({ kind: "papers", shipmentIds: [s.id], title: heading, reason, at });
  }
  if (s.status === "needs_review" || s.status === "ready") {
    const errors = s.checks.filter((c) => c.level === "error").map((c) => c.message);
    if (!s.transport.plate) errors.push(t.plateMissing);
    if (!s.driverId) errors.push(t.noDriver);
    if (errors.length) card("fix", errors.join(" · "));
    else if (s.status === "needs_review" && s.checks.some((c) => c.level === "warning")) card("check", s.checks.filter((c) => c.level === "warning").map((c) => c.message).join(" · "));
  }
  const uit = uitState(s, now);
  if (uit && uit.daysLeft <= 1) card("expiring", uit.expired ? t.expiredRedeclare : t.expiresTomorrow);
  if (s.status === "delivered" && s.confirmation === null) card("delivered", t.deliveredConfirm);
  if (s.truckChange) card("truck", t.truckChangedTo(s.truckChange.plate));
  return cards;
}

/** `driverName` turns a driver id into a name for the papers card; without it the card shows the plate only. */
/** `t`: card texts in the chosen language (English by default, as the tests expect). */
export function deriveInbox(shipments: Shipment[], now: Date = new Date(), driverName?: DriverName, t: WebStrings["cards"] = webEn.cards) {
  const cards = shipments.flatMap((s) => cardsFor(s, now, driverName, t));
  const cleanOnes = shipments.filter(isClean);
  if (cleanOnes.length) {
    cards.push({ kind: "clean", shipmentIds: cleanOnes.map((s) => s.id), title: t.shipmentsReady(cleanOnes.length), reason: t.allChecksPassed, at: cleanOnes.map(lastChange).sort().pop()! });
  }
  return {
    needsYou: cards,
    running: {
      onTheRoad: shipments.filter((s) => s.status === "declared" && (uitState(s, now)?.daysLeft ?? 2) > 1),
      notNeeded: shipments.filter((s) => !needsUit(s) && (s.status === "ready" || s.status === "delivered")),
      closed: shipments.filter((s) => s.status === "closed"),
      // Drafts the office started and left in Capture: findable, not a decision.
      drafts: shipments.filter((s) => s.status === "draft" && !isDriverDraft(s)),
    },
  };
}
