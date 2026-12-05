/**
 * app/services/savedTrips.ts
 *
 * What: the driver's last trip list, kept on the phone. Every good load saves it; with no
 *       internet the screens show the saved copy (and when it was saved) instead of an error.
 * Why:  the driver must show the UIT at the border or on the road, often with no signal.
 *       A trip holds no prices or supplier (DriverTrip), so plain AsyncStorage is fine.
 *       Pure (storage passed in) so it runs under `node --test`; app/services/driver.ts wires it.
 */
import type { DriverTrip } from "../../types";
import { storageKey } from "../../services/pane.ts";

export interface TripStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface SavedTrips {
  trips: DriverTrip[];
  /** ISO time of the last good load. */
  savedAt: string;
}

// The driver side only: the ?pane=driver page shares storage with the operator pane.
const key = (driverId: string) => storageKey("driver", `trips.${driverId}`);

export function createSavedTrips(storage: TripStorage, now: () => Date = () => new Date()) {
  /** What was last written per driver: the 3 s poll writes only when something changed. */
  const written = new Map<string, string>();

  return {
    /** Never throws: a phone that cannot save still shows the live list. */
    async save(driverId: string, trips: DriverTrip[]): Promise<void> {
      const json = JSON.stringify(trips);
      if (written.get(driverId) === json) return;
      try {
        await storage.setItem(key(driverId), JSON.stringify({ savedAt: now().toISOString(), trips }));
        written.set(driverId, json);
      } catch {
        // full or unavailable storage: the next load tries again
      }
    },

    /** The saved copy, or null when there is none or it is unreadable. */
    async read(driverId: string): Promise<SavedTrips | null> {
      try {
        const raw = await storage.getItem(key(driverId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<SavedTrips>;
        if (typeof parsed.savedAt !== "string" || !Array.isArray(parsed.trips)) return null;
        return { savedAt: parsed.savedAt, trips: parsed.trips };
      } catch {
        return null;
      }
    },

    /** "Not you?": the next driver on this phone does not see these trips. */
    async forget(driverId: string): Promise<void> {
      written.delete(driverId);
      await storage.removeItem(key(driverId)).catch(() => undefined);
    },
  };
}
