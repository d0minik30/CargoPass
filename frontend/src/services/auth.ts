/**
 * services/auth.ts
 *
 * What: one small function per auth route.
 * Why:  screens and the AuthContext call these instead of remembering URLs.
 *       All go through `apiRequest`, so token and error handling are shared.
 */
import type { SessionTokens, User } from "../types";
import { apiRequest } from "./apiClient";

export function loginRequest(email: string, password: string): Promise<SessionTokens> {
  return apiRequest<SessionTokens>("POST", "/auth/login", { body: { email, password }, auth: false });
}

/** Creates a normal "user" account (password min. 12 characters) and logs in. */
export function registerRequest(email: string, password: string): Promise<SessionTokens> {
  return apiRequest<SessionTokens>("POST", "/auth/register", { body: { email, password }, auth: false });
}

export function logoutRequest(refreshToken: string): Promise<void> {
  return apiRequest<void>("POST", "/auth/logout", { body: { refreshToken }, auth: false });
}

export async function fetchMe(): Promise<User> {
  return (await apiRequest<{ user: User }>("GET", "/me")).user;
}
