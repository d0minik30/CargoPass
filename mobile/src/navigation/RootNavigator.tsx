/**
 * navigation/RootNavigator.tsx
 *
 * What: decides which screens exist:
 *
 *         not logged in  ->  auth stack: Login
 *         logged in      ->  tabs: Shipments (inbox -> capture, review, declaration, detail) | Settings (-> AI Playground)
 *         driver         ->  stack: MyTrips -> TripDetail
 *
 * Why:  one small file to change when the app's structure changes on theme day.
 */
import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DarkTheme, DefaultTheme, NavigationContainer, type Theme as NavigationTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React, { useMemo } from "react";
import { LoadingView } from "../components/StateViews";
import { PROJECT } from "../config/project";
import { AiPlaygroundScreen } from "../screens/AiPlaygroundScreen";
import { LoginScreen } from "../screens/LoginScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { CaptureScreen } from "../screens/operator/CaptureScreen";
import { DeclarationScreen } from "../screens/operator/DeclarationScreen";
import { InboxScreen } from "../screens/operator/InboxScreen";
import { ReviewScreen } from "../screens/operator/ReviewScreen";
import { ShipmentDetailScreen } from "../screens/operator/ShipmentDetailScreen";
import { MyTripsScreen } from "../screens/driver/MyTripsScreen";
import { TripDetailScreen } from "../screens/driver/TripDetailScreen";
import { useAuth } from "../services/AuthContext";
import { useTheme } from "../theme/ThemeContext";
import { fontFamily, fontSize } from "../theme/tokens";
import type { AuthStackParamList, DriverStackParamList, MainTabParamList, OperatorStackParamList, SettingsStackParamList } from "./types";

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const OperatorStack = createNativeStackNavigator<OperatorStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();
const DriverStack = createNativeStackNavigator<DriverStackParamList>();

function DriverNavigator() {
  return (
    <DriverStack.Navigator screenOptions={{ headerTitleStyle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 2 } }}>
      <DriverStack.Screen name="MyTrips" component={MyTripsScreen} options={{ title: "My trips" }} />
      <DriverStack.Screen name="TripDetail" component={TripDetailScreen} options={{ title: "Trip" }} />
    </DriverStack.Navigator>
  );
}

function OperatorNavigator() {
  return (
    <OperatorStack.Navigator screenOptions={{ headerTitleStyle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 2 } }}>
      <OperatorStack.Screen name="Inbox" component={InboxScreen} options={{ title: "Inbox" }} />
      <OperatorStack.Screen name="Capture" component={CaptureScreen} options={{ title: "Capture documents" }} />
      <OperatorStack.Screen name="Review" component={ReviewScreen} options={{ title: "Review" }} />
      <OperatorStack.Screen name="Declaration" component={DeclarationScreen} options={{ title: "Declaration" }} />
      <OperatorStack.Screen name="ShipmentDetail" component={ShipmentDetailScreen} options={{ title: "Shipment" }} />
    </OperatorStack.Navigator>
  );
}

function SettingsNavigator() {
  return (
    <SettingsStack.Navigator>
      <SettingsStack.Screen name="SettingsHome" component={SettingsScreen} options={{ title: "Settings" }} />
      <SettingsStack.Screen name="AiPlayground" component={AiPlaygroundScreen} options={{ title: "AI Playground" }} />
    </SettingsStack.Navigator>
  );
}

const TAB_ICONS: Record<keyof MainTabParamList, keyof typeof Ionicons.glyphMap> = {
  Shipments: "file-tray-full-outline",
  Settings: "settings-outline",
};

function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false, // each tab is a stack with its own header
        tabBarIcon: ({ color, size }) => <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />,
      })}
    >
      <Tabs.Screen name="Shipments" component={OperatorNavigator} />
      <Tabs.Screen name="Settings" component={SettingsNavigator} />
    </Tabs.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="Login" component={LoginScreen} />
    </AuthStack.Navigator>
  );
}

export function RootNavigator() {
  const { state } = useAuth();
  const { colors, isDark } = useTheme();

  // Make React Navigation's headers and tab bar use our tokens.
  const navigationTheme = useMemo<NavigationTheme>(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
        notification: colors.warning,
      },
    };
  }, [colors, isDark]);

  if (state.status === "loading") return <LoadingView label={`Starting ${PROJECT.displayName}...`} />;

  return (
    <NavigationContainer theme={navigationTheme}>
      {/* `key` rebuilds navigation when the user changes, so no screen of
          the previous user stays in memory after logout. */}
      {state.status !== "signedIn" ? (
        <AuthNavigator />
      ) : state.user.role === "driver" ? (
        <DriverNavigator key={state.user.id} />
      ) : (
        <MainTabs key={state.user.id} />
      )}
    </NavigationContainer>
  );
}
