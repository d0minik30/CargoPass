import type { DocumentSource, FieldSource, ShipmentDocument } from "../../types";
import { webEn, type WebStrings } from "../i18n/strings.ts";

// Older rows have no `source`: derive it the way the backend contract says.
export function paperSource(d: ShipmentDocument): DocumentSource {
  if (d.source) return d.source;
  if (d.byDriver) return d.fromRoad === false ? "driver_loading" : "driver_road";
  return "office";
}

const hhmm = (iso: string): string | null => {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return null;
  return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
};

export function paperLabel(d: ShipmentDocument, t: WebStrings["sources"] = webEn.sources): string {
  const who = d.addedBy?.replace(/^Driver /, "");
  const time = d.addedAt ? hhmm(d.addedAt) : null;
  return [t.paper[paperSource(d)], who, time].filter(Boolean).join(" · ");
}

export function fieldSourceLine(s: FieldSource | undefined, t: WebStrings["sources"] = webEn.sources): string | null {
  if (!s) return null;
  switch (s.from) {
    case "invoice": return t.field.invoice;
    case "cmr": return t.field.cmr;
    case "aviz": return t.field.aviz;
    case "driver": return t.field.driver;
    case "request": return t.field.request;
    case "operator": return s.by ? t.field.typedBy(s.by) : t.field.typedByOffice;
  }
}

export const formatUit = (uit: string): string => (uit.length === 16 ? uit.match(/.{4}/g)!.join("-") : uit);
