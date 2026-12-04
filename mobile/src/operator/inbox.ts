/**
 * operator/inbox.ts
 *
 * What: turns the shipment list into the Inbox: what needs the operator, and what runs on its own.
 * Why:  one pure place for the rules (spec §5.3) so the screen and "Approve all" agree.
 */
import type { Shipment } from "../types";
import { uitValidity } from "../utils/uitValidity.ts";

export type InboxKind = "fix" | "check" | "clean" | "expiring" | "delivered" | "truck";
export interface InboxCard { kind: InboxKind; shipmentIds: string[]; title: string; reason: string }

const ORDER: InboxKind[] = ["fix", "expiring", "delivered", "truck", "check", "clean"];
const title = (s: Shipment) => s.partner.name ?? s.id;

/** Ready to approve and send with one tap: nothing to look at. Approved (`ready`) ones only wait to be sent. */
export function isClean(s: Shipment): boolean {
  const passed = s.status === "ready" ? s.checks.every((c) => c.level !== "error") : s.status === "needs_review" && s.checks.every((c) => c.level === "ok");
  return passed && !!s.transport.plate && !!s.driverId;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function uitState(s: Shipment, now: Date) {
  if (s.status !== "declared" || !s.uitStartDate || !s.uitValidityDays) return null;
  return uitValidity(s.uitStartDate, s.uitValidityDays, now);
}

function cardsFor(s: Shipment, now: Date): InboxCard[] {
  const cards: InboxCard[] = [];
  const card = (kind: InboxKind, reason: string) => cards.push({ kind, shipmentIds: [s.id], title: title(s), reason });
  if (s.status === "needs_review" || s.status === "ready") {
    const errors = s.checks.filter((c) => c.level === "error").map((c) => c.message);
    if (!s.transport.plate) errors.push("Truck plate is missing");
    if (!s.driverId) errors.push("Driver is not assigned");
    if (errors.length) card("fix", errors.join(" · "));
    else if (s.status === "needs_review" && s.checks.some((c) => c.level === "warning")) card("check", s.checks.filter((c) => c.level === "warning").map((c) => c.message).join(" · "));
  }
  const uit = uitState(s, now);
  if (uit && uit.daysLeft <= 1) card("expiring", uit.expired ? "Expired, re-declare" : "Expires tomorrow");
  if (s.status === "delivered" && s.confirmation === null) card("delivered", "Delivered, confirm receipt");
  if (s.truckChange) card("truck", `Truck changed to ${s.truckChange.plate}`);
  return cards;
}

export function deriveInbox(shipments: Shipment[], now: Date = new Date()) {
  const cards = shipments.flatMap((s) => cardsFor(s, now));
  const cleanOnes = shipments.filter(isClean);
  if (cleanOnes.length) {
    cards.push({ kind: "clean", shipmentIds: cleanOnes.map((s) => s.id), title: `${plural(cleanOnes.length, "shipment")} ready`, reason: "All checks passed" });
  }
  cards.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)); // stable: keeps list order inside a kind
  return {
    needsYou: cards,
    running: {
      onTheRoad: shipments.filter((s) => s.status === "declared" && (uitState(s, now)?.daysLeft ?? 2) > 1),
      notNeeded: shipments.filter((s) => s.declarationNeeded?.required === false),
      closed: shipments.filter((s) => s.status === "closed" && s.declarationNeeded?.required !== false),
    },
  };
}
