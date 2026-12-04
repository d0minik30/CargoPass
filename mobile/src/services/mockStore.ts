/**
 * services/mockStore.ts
 *
 * What: the one shared, persisted mock database for the operator web app.
 * Why:  web keeps it in localStorage so a refresh keeps the demo state; Android and tests use memory.
 */
import type { Driver, Shipment } from "../types";
import { seedData } from "./mockSeed.ts";

export interface MockData { version: number; shipments: Shipment[]; drivers: Driver[] }
export interface KeyValue { get(key: string): string | null; set(key: string, value: string): void }

export const MOCK_KEY = "etc.mock.v1";

export function createStore(kv: KeyValue, seed: () => MockData) {
  const write = (data: MockData): void => kv.set(MOCK_KEY, JSON.stringify(data));
  return {
    read(): MockData {
      const raw = kv.get(MOCK_KEY);
      if (raw) {
        try {
          const data = JSON.parse(raw) as MockData;
          if (data.version === seed().version) return data;
        } catch {
          // shortcut: a corrupt entry is silently replaced by the seed.
        }
      }
      const fresh = seed();
      write(fresh);
      return fresh;
    },
    write,
    reset(): void { write(seed()); },
  };
}

const memory = new Map<string, string>();
const kv: KeyValue = typeof localStorage !== "undefined"
  ? { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) }
  : { get: (k) => memory.get(k) ?? null, set: (k, v) => void memory.set(k, v) };

export const mockStore = createStore(kv, seedData);
