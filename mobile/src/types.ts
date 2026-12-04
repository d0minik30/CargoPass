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

/** The generic example entity (rename on theme day). */
export interface Item {
  id: string;
  ownerId: string;
  title: string;
  /** Free-form, e.g. "open", "done": 1-32 lowercase letters, digits, - or _. */
  status: string;
  /** Any JSON object for theme-specific fields (max 16 000 characters as JSON). */
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface NewItemInput {
  title: string;
  status?: string;
  data?: Record<string, unknown>;
}

/** PATCH /items/:id: send at least one field. `data` replaces the whole object. */
export type ItemChanges = Partial<NewItemInput>;

/** GET /ai/tasks */
export interface AiTaskInfo {
  id: string;
  description: string;
  acceptsImage: boolean;
}

export type AiProviderName = "openai-compatible" | "anthropic" | "mock";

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
 * GET /driver/shipments: one trip as the driver sees it. No prices and no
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
export interface ShipmentDocument { id: string; kind: DocumentKind; uri: string }
export interface AuditEntry { at: string; who: string; what: string }
export interface Driver { id: string; name: string }
export interface Shipment {
  id: string; status: ShipmentStatus; createdAt: string;
  operationType: 10;
  partner: { name: string | null; country: string | null; taxId: string | null };
  goods: GoodsLine[];
  transport: { plate: string | null; carrierName: string | null; carrierCountry: string | null; date: string | null };
  route: { borderCrossing: number | null; endAddress: string };
  documents: ShipmentDocument[];
  checks: FieldCheck[];
  declarationNeeded: { required: boolean; reason: string } | null;
  driverId: string | null;
  uit: string | null; uitStartDate: string | null; uitValidityDays: number | null;
  confirmation: "full" | "partial" | "rejected" | null;
  truckChange: { plate: string } | null;
  audit: AuditEntry[];
}
