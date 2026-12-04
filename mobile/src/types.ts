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
