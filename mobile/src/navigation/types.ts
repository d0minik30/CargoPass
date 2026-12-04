/**
 * navigation/types.ts
 *
 * What: the list of screens and the parameters each one receives.
 * Why:  TypeScript then checks every `navigation.navigate(...)` call, so a
 *       misspelt screen name or a missing id is a compile error.
 */
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

/** Shown while nobody is logged in. */
export type AuthStackParamList = {
  Login: undefined;
};

/** Screens inside the "Home" tab. */
export type HomeStackParamList = {
  ItemsList: undefined;
  /** Without `itemId` the screen creates a new item. */
  ItemDetail: { itemId?: string };
};

/** Logged in as a driver: no tabs, just the trips. */
export type DriverStackParamList = {
  MyTrips: undefined;
  TripDetail: { tripId: string };
};

/** The bottom tabs after login. */
export type MainTabParamList = {
  Home: undefined;
  Ai: undefined;
  Settings: undefined;
};

export type ItemsListProps = NativeStackScreenProps<HomeStackParamList, "ItemsList">;
export type ItemDetailProps = NativeStackScreenProps<HomeStackParamList, "ItemDetail">;
export type AiPlaygroundProps = BottomTabScreenProps<MainTabParamList, "Ai">;
export type SettingsProps = BottomTabScreenProps<MainTabParamList, "Settings">;
export type MyTripsProps = NativeStackScreenProps<DriverStackParamList, "MyTrips">;
export type TripDetailProps = NativeStackScreenProps<DriverStackParamList, "TripDetail">;
