/**
 * services/AuthContext.tsx
 *
 * What: knows whether someone is logged in, and offers `signIn`, `signUp`
 *       and `signOut`.
 * Why:  one source of truth for "who is using the app". Navigation, the
 *       and the screens read it from here.
 *
 * Note: the role stored here only decides which buttons are SHOWN. The
 *       server checks the role again on every request.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "../types";
import { fetchMe, loginRequest, logoutRequest, registerRequest } from "./auth";
import { ApiError, setSessionExpiredHandler } from "./apiClient";
import { clearSession, getRefreshToken, getStoredUser, saveSession } from "./tokenStorage";

type AuthState =
  | { status: "loading"; user: null } // app just started, checking secure storage
  | { status: "signedOut"; user: null }
  | { status: "signedIn"; user: User };

interface AuthContextValue {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  /** Creates an account and logs in with it. */
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", user: null });

  // On app start: is there a saved session?
  useEffect(() => {
    let cancelled = false;

    async function restore(): Promise<void> {
      const [refreshToken, storedUser] = await Promise.all([getRefreshToken(), getStoredUser()]);
      if (!refreshToken || !storedUser) {
        if (!cancelled) setState({ status: "signedOut", user: null });
        return;
      }
      try {
        // Ask the server who we are (this also refreshes an expired token).
        const user = await fetchMe();
        if (!cancelled) setState({ status: "signedIn", user });
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.isNetworkError) {
          // Offline: trust the saved user so the app still opens.
          setState({ status: "signedIn", user: storedUser });
        } else {
          await clearSession();
          setState({ status: "signedOut", user: null });
        }
      }
    }

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  // The API client tells us when the refresh token stopped working.
  useEffect(() => {
    setSessionExpiredHandler(() => setState({ status: "signedOut", user: null }));
    return () => setSessionExpiredHandler(null);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const tokens = await loginRequest(email.trim().toLowerCase(), password);
    await saveSession(tokens);
    setState({ status: "signedIn", user: tokens.user });
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const tokens = await registerRequest(email.trim().toLowerCase(), password);
    await saveSession(tokens);
    setState({ status: "signedIn", user: tokens.user });
  }, []);

  const signOut = useCallback(async () => {
    const refreshToken = await getRefreshToken();
    try {
      // Tell the server to revoke the session. If we are offline the local
      // logout still happens; the refresh token then simply expires.
      if (refreshToken) await logoutRequest(refreshToken);
    } catch {
      // ignored on purpose, see comment above
    }
    await clearSession();
    setState({ status: "signedOut", user: null });
  }, []);

  const value = useMemo(() => ({ state, signIn, signUp, signOut }), [state, signIn, signUp, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
}

/** For screens that are only shown after login. */
export function useCurrentUser(): User {
  const { state } = useAuth();
  if (state.status !== "signedIn") throw new Error("No user is signed in.");
  return state.user;
}
