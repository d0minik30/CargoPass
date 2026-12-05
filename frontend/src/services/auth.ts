/**
 * services/auth.ts
 *
 * What: asks the server who the app acts as (no login page: the office account).
 * Why:  the AuthContext calls this instead of remembering the URL.
 */
import type { User } from "../types";
import { apiRequest } from "./apiClient";

export async function fetchMe(): Promise<User> {
  return (await apiRequest<{ user: User }>("GET", "/me")).user;
}
