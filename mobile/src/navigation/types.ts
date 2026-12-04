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

/** Logged in as a driver: no tabs, just the trips. */
export type DriverStackParamList = {
  MyTrips: undefined;
  TripDetail: { tripId: string };
};

/** The bottom tabs after login. */
export type MainTabParamList = {
  Shipments: undefined;
  Settings: undefined;
};

export type SettingsProps = NativeStackScreenProps<SettingsStackParamList, "SettingsHome">;
export type MyTripsProps = NativeStackScreenProps<DriverStackParamList, "MyTrips">;
export type TripDetailProps = NativeStackScreenProps<DriverStackParamList, "TripDetail">;
