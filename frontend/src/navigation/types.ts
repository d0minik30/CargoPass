/**
 * navigation/types.ts
 *
 * What: the list of screens and the parameters each one receives.
 * Why:  TypeScript then checks every `navigation.navigate(...)` call, so a
 *       misspelt screen name or a missing id is a compile error.
 */
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

/** Screens inside the "Shipments" tab. */
export type OperatorStackParamList = {
  Inbox: undefined;
  /** `fresh`: just made with New shipment; kept only when the operator saves it or reads it. */
  Capture: { shipmentId?: string; fresh?: boolean }; // no id: a new shipment, created at the first save
  Review: { shipmentId: string };
  Declaration: { shipmentId: string };
  ShipmentDetail: { shipmentId: string };
};

/** Screens inside the "Drivers" tab. */
export type DriversStackParamList = {
  DriversHome: undefined;
};

/** Screens inside the "Settings" tab. */
export type SettingsStackParamList = {
  SettingsHome: undefined;
};

/** Driver side before a name is picked (drivers have no login). */
export type DriverLoginStackParamList = {
  DriverLogin: undefined;
};

/** Driver side once a name is picked: no tabs, just the trips. */
export type DriverStackParamList = {
  MyTrips: undefined;
  TripDetail: { tripId: string };
  /**
   * New papers: `plate` prefilled from the driver's last trip. Photos for a trip that exists:
   * `tripId`, and `withInvoice` only while the office still has the papers (from the road: CMR / aviz).
   */
  SendPapers: { plate: string | null; tripId?: string; withInvoice?: boolean };
};

/** The office side's bottom tabs. */
export type MainTabParamList = {
  Shipments: undefined;
  Drivers: undefined;
  Settings: undefined;
};

export type DriversProps = NativeStackScreenProps<DriversStackParamList, "DriversHome">;
export type SettingsProps = NativeStackScreenProps<SettingsStackParamList, "SettingsHome">;
export type MyTripsProps = NativeStackScreenProps<DriverStackParamList, "MyTrips">;
export type TripDetailProps = NativeStackScreenProps<DriverStackParamList, "TripDetail">;
export type SendPapersProps = NativeStackScreenProps<DriverStackParamList, "SendPapers">;
