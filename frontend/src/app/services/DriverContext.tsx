/**
 * app/services/DriverContext.tsx
 *
 * What: on the driver side, which driver is logged in on this device. The driver types the code
 *       the office gave them (no list of names); the app keeps the session until "Log out", or
 *       until the server refuses the token (the office gave a new code).
 * Why:  the driver screens read the id from here to call /drivers/:id/... with that driver's token.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Driver } from "../../types";
import { fetchMe, forgetSavedTrips, loginDriver, logoutDriver, setDriverLoggedOutHandler } from "./driver";
import { cancelExpiryReminders } from "./expiryNotifications";
import { clearDriver, getDriverToken, getStoredDriver, saveDriver } from "../../services/tokenStorage";

interface DriverContextValue {
  /** undefined = still reading storage, null = nobody logged in. */
  driver: Driver | null | undefined;
  /** Throws the server's error (e.g. WRONG_CODE) so the login screen can show it. */
  logIn: (code: string) => Promise<void>;
  logOut: () => Promise<void>;
  /** Asks the server for this driver's name and truck plate again (the office may have changed them). Never throws. */
  refreshMe: () => Promise<void>;
}

const DriverContext = createContext<DriverContextValue | null>(null);

export function DriverProvider({ children }: { children: React.ReactNode }) {
  const [driver, setDriver] = useState<Driver | null | undefined>(undefined);
  // The logged-out handler can fire from any request: it reads the driver of now, not of its render.
  const current = useRef(driver);
  current.current = driver;

  // Ask the server who this token is: a new name or truck plate from the office is saved; a refused token (new
  // code, driver removed) logs out through the 401 handler; no internet keeps the saved driver.
  const refreshMe = useCallback(async () => {
    const saved = current.current;
    if (!saved) return;
    try {
      const me = await fetchMe();
      const token = await getDriverToken();
      if (!token || current.current?.id !== saved.id || me.id !== saved.id) return; // logged out or switched meanwhile
      if (me.name === saved.name && (me.plate ?? null) === (saved.plate ?? null)) return;
      await saveDriver(me, token);
      setDriver(me);
    } catch {
      // offline or a server error: keep the saved driver
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const saved = await getStoredDriver().catch(() => null); // unreadable storage: just ask again
      if (cancelled) return;
      current.current = saved;
      setDriver(saved);
      await refreshMe();
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshMe]);

  const logIn = useCallback(async (code: string) => {
    const { driver: loggedIn, token } = await loginDriver(code);
    await saveDriver(loggedIn, token);
    setDriver(loggedIn);
  }, []);

  /** Clears this phone; `tellServer` false when the server already refused the token. */
  const leave = useCallback(async (tellServer: boolean) => {
    const leaving = current.current;
    try {
      if (tellServer) await logoutDriver().catch(() => undefined); // offline: the phone still logs out
      await cancelExpiryReminders(); // the next driver gets none of these UIT reminders (never throws)
      if (leaving) await forgetSavedTrips(leaving.id); // nor sees these trips
      await clearDriver();
    } finally {
      setDriver(null); // never leave the driver stuck on a dead "Log out"
    }
  }, []);

  const logOut = useCallback(() => leave(true), [leave]);

  useEffect(() => {
    setDriverLoggedOutHandler(() => void leave(false));
    return () => setDriverLoggedOutHandler(null);
  }, [leave]);

  const value = useMemo(() => ({ driver, logIn, logOut, refreshMe }), [driver, logIn, logOut, refreshMe]);
  return <DriverContext.Provider value={value}>{children}</DriverContext.Provider>;
}

export function useDriver(): DriverContextValue {
  const value = useContext(DriverContext);
  if (!value) throw new Error("useDriver must be used inside <DriverProvider>.");
  return value;
}

/** For screens that are only shown once a driver is logged in. */
export function useCurrentDriver(): Driver {
  const { driver } = useDriver();
  if (!driver) throw new Error("No driver is logged in.");
  return driver;
}
