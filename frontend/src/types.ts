/**
 * types.ts
 *
 * What: the shapes of the data the backend sends and receives.
 * Why:  one shared description keeps the screens and the API functions in
 *       agreement. Mirrors backend/src/modules/{auth,items,ai}.
 */

/** The backend roles. "user" = office operator; "driver" sees only their own trips. */
export type Role = "user" | "admin" | "driver";

export interface User {
  id: string;
  email: string;
  role: Role;
}

/** Answer of /auth/login, /auth/register and /auth/refresh. */
export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  user: User;
}

/** GET /ai/tasks */
export interface AiTaskInfo {
  id: string;
  description: string;
  acceptsImage: boolean;
}

export type AiProviderName = "openai-compatible" | "anthropic";

/** GET /ai/health */
export interface AiHealth {
  provider: AiProviderName;
  model: string;
  reachable: boolean;
}

/** POST /ai/run */
export interface AiRunResult<T> {
  task: string;
  output: T;
  provider: AiProviderName;
  model: string;
  durationMs: number;
}

/** Shipment lifecycle (docs/PROJECT.md §2.5). `expired` is derived from the UIT, never stored. */
export type ShipmentStatus = "draft" | "needs_review" | "ready" | "submitted" | "declared" | "delivered" | "closed";

/**
 * GET /drivers/:driverId/trips: one trip as the driver sees it. No prices and no
 * supplier details: the backend leaves them out, the app does not just hide them.
 */
export interface DriverTrip {
  id: string;
  status: ShipmentStatus;
  /** Route start and end as shown on the road, e.g. "Petea" and "Cluj-Napoca". */
  routeFrom: string;
  routeTo: string;
  /** The company the goods are delivered to. */
  clientName: string;
  plate: string;
  /** Set once ANAF issued it (status "declared" and later). */
  uit: string | null;
  /** "YYYY-MM-DD", the declared transport start. */
  uitStartDate: string | null;
  /** 5 or 15 calendar days. */
  uitValidityDays: number | null;
  /** Photos this driver sent for the trip (papers at loading, CMR / aviz from the road). */
  documentCount: number;
  /** Of those, pages per paper type ("Papers sent" checklist). Missing on trips saved offline by an older app. */
  sentPages?: { invoice: number; cmr: number };
  /** TRUCK CHANGED reported, waiting for the office to send it to ANAF; then `plate` is the new one. */
  truckChange: { plate: string } | null;
  /**
   * Is a UIT needed (over 500 kg gross or 10,000 lei)? `required: false` on a `ready` trip = drive
   * with no UIT. null = not worked out yet, which is NOT "no UIT". `reason` is the office's English;
   * the phone words it from `grossKg` (the load's gross weight) in the driver's language.
   */
  declarationNeeded: { required: boolean; reason: string; grossKg?: number } | null;
}

// --- Operator web: shipment as the operator sees it (docs/superpowers/specs/2026-12-05-frontend-design.md) ---

export type CheckLevel = "ok" | "warning" | "error";
/** `field` is a path such as "transport.plate" or "goods.1.ncCode". */
export interface FieldCheck { field: string; level: CheckLevel; message: string }
export interface GoodsLine {
  description: string; ncCode: string | null; quantity: number | null; unit: string | null;
  netKg: number | null; grossKg: number | null; valueLei: number | null;
}
export type DocumentKind = "invoice" | "cmr" | "aviz";
export type DocumentSource = "buyer" | "supplier" | "carrier" | "office" | "driver_loading" | "driver_road";
export interface ShipmentDocument {
  id: string; kind: DocumentKind; uri: string; number?: string | null; date?: string | null; byDriver?: boolean;
  source?: DocumentSource; addedBy?: string; addedAt?: string; fromRoad?: boolean;
}
export type FieldSourceKey = "partner" | "goods" | "transport.plate" | "transport.trailerPlate" | "transport.carrier" | "transport.date" | "route.endAddress" | "route.borderCrossing" | "driverId";
export interface FieldSource { from: "invoice" | "cmr" | "aviz" | "driver" | "operator" | "request"; documentId?: string | null; by?: string | null; at?: string | null }
export interface AuditEntry { at: string; who: string; what: string }
export interface Driver {
  id: string;
  name: string;
  /** The driver's usual truck, set by the office (ANAF form, e.g. CJ12ABC); null = none: the phone uses the last trip's. */
  plate?: string | null;
  /** Office list only: false = no login code yet (give one with "New code"). */
  hasCode?: boolean;
}
/** A driver with their login code: answered once, by "Add driver" and "New code". */
export interface DriverWithCode extends Driver { code: string }
export interface Shipment {
  id: string; status: ShipmentStatus; createdAt: string;
  operationType: 10;
  partner: { name: string | null; country: string | null; taxId: string | null };
  goods: GoodsLine[];
  transport: { plate: string | null; trailerPlate?: string | null; carrierName: string | null; carrierCountry: string | null; carrierCode?: string | null; date: string | null };
  /** The buyer's transport e-mail pasted by the operator (carrier, plates, date, border). */
  transportRequest?: { text: string; source: "buyer" | "supplier" | "carrier" | "office"; addedBy: string; addedAt: string } | null;
  route: { borderCrossing: number | null; endAddress: string };
  documents: ShipmentDocument[];
  checks: FieldCheck[];
  declarationNeeded: { required: boolean; reason: string } | null;
  driverId: string | null;
  uit: string | null; uitStartDate: string | null; uitValidityDays: number | null;
  confirmation: "full" | "partial" | "rejected" | null;
  truckChange: { plate: string } | null;
  fieldSources?: Partial<Record<FieldSourceKey, FieldSource>>;
  audit: AuditEntry[];
  /** The driver started this draft with "Send papers" (set by the backend). */
  fromDriver?: boolean;
  /** The server reads the driver's papers on its own once all are sent; "failed" says why in `message`. */
  autoRead?: { state: "reading" | "done" | "failed"; at: string; message: string | null } | null;
}
