import type { DocumentSource, FieldSource, ShipmentDocument } from "../../types";

const SOURCE_WORDS: Record<DocumentSource, string> = {
  buyer: "From the buyer",
  supplier: "From the supplier",
  carrier: "From the carrier",
  office: "From the office",
  driver_loading: "From the driver at loading",
  driver_road: "From the road",
};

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

export function paperLabel(d: ShipmentDocument): string {
  const who = d.addedBy?.replace(/^Driver /, "");
  const time = d.addedAt ? hhmm(d.addedAt) : null;
  return [SOURCE_WORDS[paperSource(d)], who, time].filter(Boolean).join(" · ");
}

export function fieldSourceLine(s: FieldSource | undefined): string | null {
  if (!s) return null;
  switch (s.from) {
    case "invoice": return "from the invoice";
    case "cmr": return "from the CMR";
    case "aviz": return "from the delivery note";
    case "driver": return "from the driver";
    case "request": return "from the transport e-mail";
    case "operator": return s.by ? `typed by ${s.by}` : "typed by the office";
  }
}

export const formatUit = (uit: string): string => (uit.length === 16 ? uit.match(/.{4}/g)!.join("-") : uit);
