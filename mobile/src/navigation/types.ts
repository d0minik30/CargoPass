/**
 * navigation/types.ts
 *
 * What: the list of screens and the parameters each one receives.
 * Why:  TypeScript then checks every `navigation.navigate(...)` call, so a
 *       misspelt screen name or a missing id is a compile error.
 */
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

/** Shown while nobody is logged in. */
export type AuthStackParamList = {
  Login: undefined;
};

/** Screens inside the "Shipments" tab. */
export type OperatorStackParamList = {
  Inbox: undefined;
  Capture: { shipmentId: string };
  Review: { shipmentId: string };
  Declaration: { shipmentId: string };
  ShipmentDetail: { shipmentId: string };
};

/** Screens inside the "Settings" tab. */
export type SettingsStackParamList = {
  SettingsHome: undefined;
  AiPlayground: undefined;
};

/** Driver side before a name is picked (drivers have no login). */
export type DriverPickerStackParamList = {
  DriverPicker: undefined;
};

/** Driver side once a name is picked: no tabs, just the trips. */
export type DriverStackParamList = {
  MyTrips: undefined;
  TripDetail: { tripId: string };
  /** Plate prefilled from the driver's last trip, if any. */
  SendPapers: { plate: string | null };
};

/** The bottom tabs after login. */
export type MainTabParamList = {
  Shipments: undefined;
  Settings: undefined;
};

export type SettingsProps = NativeStackScreenProps<SettingsStackParamList, "SettingsHome">;
export type MyTripsProps = NativeStackScreenProps<DriverStackParamList, "MyTrips">;
export type TripDetailProps = NativeStackScreenProps<DriverStackParamList, "TripDetail">;
export type SendPapersProps = NativeStackScreenProps<DriverStackParamList, "SendPapers">;
