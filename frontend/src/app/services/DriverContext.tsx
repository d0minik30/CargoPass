/**
 * app/services/DriverContext.tsx
 *
 * What: on the driver side, which driver uses this device. Drivers have no login:
 *       they pick their name once, and the app keeps it until "Not you?".
 * Why:  the driver screens read the id from here to call /drivers/:id/...
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Driver } from "../../types";
import { forgetSavedTrips } from "./driver";
import { cancelExpiryReminders } from "./expiryNotifications";
import { clearDriver, getStoredDriver, saveDriver } from "../../services/tokenStorage";

interface DriverContextValue {
  /** undefined = still reading storage, null = nobody picked yet. */
  driver: Driver | null | undefined;
  pick: (driver: Driver) => Promise<void>;
  forget: () => Promise<void>;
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

  const pick = useCallback(async (picked: Driver) => {
    await saveDriver(picked);
    setDriver(picked);
  }, []);

  const forget = useCallback(async () => {
    try {
      await cancelExpiryReminders(); // nor gets their UIT reminders (never throws)
      if (driver) await forgetSavedTrips(driver.id); // the next driver on this phone sees none of these trips
      await clearDriver();
    } finally {
      setDriver(null); // never leave the driver stuck on a dead "Not you?"
    }
  }, [driver]);

  const value = useMemo(() => ({ driver, pick, forget }), [driver, pick, forget]);
  return <DriverContext.Provider value={value}>{children}</DriverContext.Provider>;
}

export function useDriver(): DriverContextValue {
  const value = useContext(DriverContext);
  if (!value) throw new Error("useDriver must be used inside <DriverProvider>.");
  return value;
}

/** For screens that are only shown once a driver is picked. */
export function useCurrentDriver(): Driver {
  const { driver } = useDriver();
  if (!driver) throw new Error("No driver is picked.");
  return driver;
}
