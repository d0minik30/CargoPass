/**
 * app/services/DriverContext.tsx
 *
 * What: on the driver side, which driver is logged in on this device. The driver types the code
 *       the office gave them (no list of names); the app keeps the session until "Log out", or
 *       until the server refuses the token (the office gave a new code).
 * Why:  the driver screens read the id from here to call /drivers/:id/... with that driver's token.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Driver } from "../../types";
import { forgetSavedTrips, loginDriver, logoutDriver, setDriverLoggedOutHandler } from "./driver";
import { cancelExpiryReminders } from "./expiryNotifications";
import { clearDriver, getStoredDriver, saveDriver } from "../../services/tokenStorage";

interface DriverContextValue {
  /** undefined = still reading storage, null = nobody logged in. */
  driver: Driver | null | undefined;
  /** Throws the server's error (e.g. WRONG_CODE) so the login screen can show it. */
  logIn: (code: string) => Promise<void>;
  logOut: () => Promise<void>;
}

const DriverContext = createContext<DriverContextValue | null>(null);

export function DriverProvider({ children }: { children: React.ReactNode }) {
  const [driver, setDriver] = useState<Driver | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    getStoredDriver()
      .catch(() => null) // unreadable storage: just ask again
      .then((saved) => {
        if (!cancelled) setDriver(saved);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logIn = useCallback(async (code: string) => {
    const { driver: loggedIn, token } = await loginDriver(code);
    await saveDriver(loggedIn, token);
    setDriver(loggedIn);
  }, []);

  /** Clears this phone; `tellServer` false when the server already refused the token. */
  const leave = useCallback(
    async (tellServer: boolean) => {
      try {
        if (tellServer) await logoutDriver().catch(() => undefined); // offline: the phone still logs out
        await cancelExpiryReminders(); // the next driver gets none of these UIT reminders (never throws)
        if (driver) await forgetSavedTrips(driver.id); // nor sees these trips
        await clearDriver();
      } finally {
        setDriver(null); // never leave the driver stuck on a dead "Log out"
      }
    },
    [driver],
  );

  const logOut = useCallback(() => leave(true), [leave]);

  useEffect(() => {
    setDriverLoggedOutHandler(() => void leave(false));
    return () => setDriverLoggedOutHandler(null);
  }, [leave]);

  const value = useMemo(() => ({ driver, logIn, logOut }), [driver, logIn, logOut]);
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
