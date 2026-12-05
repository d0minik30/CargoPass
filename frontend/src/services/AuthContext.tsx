/**
 * services/AuthContext.tsx
 *
 * What: who the office side acts as. There is no login page: at start the app asks the
 *       server (GET /me), which answers with the office account (backend OFFICE_LOGIN=off).
 * Why:  one source of truth for "who is using the app". Navigation and the
 *       screens read it from here.
 *
 * Note: the role stored here only decides which buttons are SHOWN. The
 *       server checks the role again on every request.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "../types";
import { fetchMe } from "./auth";
import { errorMessage } from "./apiClient";
import { clearSession } from "./tokenStorage";

type AuthState =
  | { status: "loading"; user: null } // app just started, asking the server
  | { status: "error"; user: null; message: string } // server not reachable
  | { status: "signedIn"; user: User };

interface AuthContextValue {
  state: AuthState;
  /** Asks the server again (after an error). */
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", user: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading", user: null });
    // Tokens left from the old login page are dropped: the server needs none.
    void clearSession()
      .then(fetchMe)
      .then(
        (user) => !cancelled && setState({ status: "signedIn", user }),
        (error: unknown) => !cancelled && setState({ status: "error", user: null, message: errorMessage(error) }),
      );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const value = useMemo(() => ({ state, retry }), [state, retry]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
}

/** For screens shown once the server answered. */
export function useCurrentUser(): User {
  const { state } = useAuth();
  if (state.status !== "signedIn") throw new Error("No user is signed in.");
  return state.user;
}
