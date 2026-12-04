/**
 * services/driver.ts
 *
 * What: the driver's trips (GET /driver/shipments) and the Delivered tap.
 * Why:  the driver screens never call fetch directly.
 */
import type { DriverTrip } from "../types";
import { apiRequest } from "./apiClient";

// shortcut: the /driver/* routes are not in the backend yet; delete USE_MOCK and the mock below when they land.
const USE_MOCK = true;

export async function listMyTrips(): Promise<DriverTrip[]> {
  if (USE_MOCK) return mockTrips.map((trip) => ({ ...trip }));
  return apiRequest<DriverTrip[]>("GET", "/driver/shipments");
}

export async function markDelivered(tripId: string): Promise<void> {
  if (USE_MOCK) {
    const trip = mockTrips.find((t) => t.id === tripId);
    if (trip) trip.status = "delivered";
    return;
  }
  await apiRequest<unknown>("POST", `/driver/shipments/${encodeURIComponent(tripId)}/delivered`);
}

// --- mock data, dates relative to today so the countdowns stay meaningful ---

const isoDaysAgo = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** A UIT in ANAF's format: 14 characters + the last two digits of their ASCII sum. */
const mockUit = (body: string): string => {
  const sum = [...body].reduce((total, ch) => total + ch.charCodeAt(0), 0);
  return body + String(sum % 100).padStart(2, "0");
};

const mockTrips: DriverTrip[] = [
  { id: "t1", status: "declared", routeFrom: "Petea", routeTo: "Cluj-Napoca", clientName: "Transilvania Distrib SRL", plate: "CJ12ABC", uit: mockUit("8K3MXT6W2Q9D4F"), uitStartDate: isoDaysAgo(4), uitValidityDays: 15 },
  { id: "t2", status: "declared", routeFrom: "Borș 2", routeTo: "Oradea", clientName: "Bihor Agro SRL", plate: "BH07XYZ", uit: mockUit("4P7RCN1V8H2L5E"), uitStartDate: isoDaysAgo(3), uitValidityDays: 5 },
  { id: "t3", status: "ready", routeFrom: "Nădlac 2", routeTo: "Arad", clientName: "Vest Logistic SRL", plate: "AR21MKT", uit: null, uitStartDate: null, uitValidityDays: null },
  { id: "t4", status: "closed", routeFrom: "Petea", routeTo: "Satu Mare", clientName: "Nord Metal SRL", plate: "SM05TRK", uit: mockUit("2D9KQW4M7T1X6C"), uitStartDate: isoDaysAgo(9), uitValidityDays: 15 },
];
