/**
 * navigation/RootNavigator.tsx
 *
 * What: decides which screens exist:
 *
 *         office (no login) ->  tabs: Shipments (inbox -> capture, review, declaration, detail) | Drivers | Settings
 *         driver side    ->  not logged in: DriverLogin (the office's code); logged in: MyTrips -> TripDetail, SendPapers
 *                           (the Android app, and the web page ?pane=driver; no login)
 *
 * Why:  one small file to change when the app's structure changes on theme day.
 */
import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DarkTheme, DefaultTheme, NavigationContainer, StackActions, type NavigationProp, type ParamListBase, type Theme as NavigationTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React, { useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { ErrorView, LoadingView } from "../components/StateViews";
import { PROJECT } from "../config/project";
import { SettingsScreen } from "../screens/SettingsScreen";
import { CaptureScreen } from "../web/screens/CaptureScreen";
import { DeclarationScreen } from "../web/screens/DeclarationScreen";
import { DriversScreen } from "../web/screens/DriversScreen";
import { InboxScreen } from "../web/screens/InboxScreen";
import { BackButton } from "../web/components/BackButton";
import { HomeButton } from "../web/components/HomeButton";
import { ParcelIcon, TruckIcon } from "../web/components/NavIcons";
import { OfficeHeaderRight } from "../web/components/OfficeHeader";
import { ReviewScreen } from "../web/screens/ReviewScreen";
import { ShipmentDetailScreen } from "../web/screens/ShipmentDetailScreen";
import { DriverLoginScreen } from "../app/screens/DriverLoginScreen";
import { MyTripsScreen } from "../app/screens/MyTripsScreen";
import { SendPapersScreen } from "../app/screens/SendPapersScreen";
import { TripDetailScreen } from "../app/screens/TripDetailScreen";
import { driverNavigation, useOpenTripFromNotification } from "../app/services/notificationTaps";
import { useAuth } from "../services/AuthContext";
import { DriverProvider, useDriver } from "../app/services/DriverContext";
import { LanguageSwitch, useStrings } from "../i18n/LanguageContext";
import { useWebStrings } from "../web/i18n/useWebStrings";
import { isDriverMode } from "../services/pane";
import { useTheme } from "../theme/ThemeContext";
import { fontFamily, fontSize } from "../theme/tokens";
import type { DriverLoginStackParamList, DriverStackParamList, DriversStackParamList, MainTabParamList, OperatorStackParamList, SettingsStackParamList } from "./types";

const OperatorStack = createNativeStackNavigator<OperatorStackParamList>();
const DriversStack = createNativeStackNavigator<DriversStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();
const DriverStack = createNativeStackNavigator<DriverStackParamList>();
const DriverLoginStack = createNativeStackNavigator<DriverLoginStackParamList>();

/** Decided once at start: the phone app, or the presentation's ?pane=driver. */
const DRIVER_MODE = isDriverMode(Platform.OS, Platform.OS === "web" ? location.search : "");

function DriverNavigator() {
  const s = useStrings();
  return (
    <DriverStack.Navigator screenOptions={{ headerTitleStyle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 2 } }}>
      <DriverStack.Screen name="MyTrips" component={MyTripsScreen} options={{ title: s.trips.title }} />
      <DriverStack.Screen name="TripDetail" component={TripDetailScreen} options={{ title: s.trip.title }} />
      <DriverStack.Screen name="SendPapers" component={SendPapersScreen} options={{ title: s.papers.title }} />
    </DriverStack.Navigator>
  );
}

function DriverSide() {
  const { driver } = useDriver();
  const s = useStrings();
  useOpenTripFromNotification(driver?.id ?? null); // a tap on a reminder or trip update opens that trip
  if (driver === undefined) return <LoadingView label={s.common.loading} />;
  if (driver === null) {
    return (
      <DriverLoginStack.Navigator screenOptions={{ headerTitleStyle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 2 } }}>
        <DriverLoginStack.Screen name="DriverLogin" component={DriverLoginScreen} options={{ title: s.login.title, headerRight: () => <LanguageSwitch /> }} />
      </DriverLoginStack.Navigator>
    );
  }
  // `key` rebuilds the stack when another driver is picked, so no trip of the previous one stays.
  return <DriverNavigator key={driver.id} />;
}

/**
 * The office header on every screen of both tabs: back arrow (when there is a screen behind),
 * the CargoPass wordmark (Home = the Inbox), the title; on the right the menu, our company,
 * RO | EN and who is signed in. It replaces the phone-style tab bar.
 */
function officeHeader(navigation: NavigationProp<ParamListBase>, active: keyof MainTabParamList) {
  // A screen behind in this tab's own stack (canGoBack() would also count the other tab).
  const behind = navigation.getState().index > 0;
  return {
    headerTitleStyle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 2 },
    headerLeft: () => (
      <View style={styles.headerLeft}>
        {behind ? <BackButton onPress={() => navigation.goBack()} /> : null}
        <HomeButton
          onPress={() => {
            if (behind) navigation.dispatch(StackActions.popToTop());
            navigation.getParent()?.navigate("Shipments", { screen: "Inbox" });
          }}
        />
      </View>
    ),
    headerRight: () => <OfficeHeaderRight active={active} />,
  };
}

function OperatorNavigator() {
  const t = useWebStrings();
  return (
    <OperatorStack.Navigator screenOptions={({ navigation }) => officeHeader(navigation, "Shipments")}>
      <OperatorStack.Screen name="Inbox" component={InboxScreen} options={{ title: t.inbox.title }} />
      <OperatorStack.Screen name="Capture" component={CaptureScreen} options={{ title: t.capture.title }} />
      <OperatorStack.Screen name="Review" component={ReviewScreen} options={{ title: t.review.title }} />
      <OperatorStack.Screen name="Declaration" component={DeclarationScreen} options={{ title: t.declaration.title }} />
      <OperatorStack.Screen name="ShipmentDetail" component={ShipmentDetailScreen} options={{ title: t.detail.title }} />
    </OperatorStack.Navigator>
  );
}

function DriversNavigator() {
  const t = useWebStrings();
  return (
    <DriversStack.Navigator screenOptions={({ navigation }) => officeHeader(navigation, "Drivers")}>
      <DriversStack.Screen name="DriversHome" component={DriversScreen} options={{ title: t.drivers.title }} />
    </DriversStack.Navigator>
  );
}

function SettingsNavigator() {
  const t = useWebStrings();
  return (
    <SettingsStack.Navigator screenOptions={({ navigation }) => officeHeader(navigation, "Settings")}>
      <SettingsStack.Screen name="SettingsHome" component={SettingsScreen} options={{ title: t.settings.title }} />
    </SettingsStack.Navigator>
  );
}

const TAB_ICONS: Record<keyof MainTabParamList, (p: { size: number; color: string }) => React.ReactElement> = {
  Shipments: (p) => <ParcelIcon {...p} />,
  Drivers: (p) => <TruckIcon {...p} />,
  Settings: (p) => <Ionicons name="settings-outline" {...p} />,
};

function MainTabs() {
  const t = useWebStrings();
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false, // each tab is a stack with its own header
        tabBarStyle: { display: "none" }, // the office header's menu takes its place
        tabBarIcon: ({ color, size }) => TAB_ICONS[route.name]({ size, color }),
      })}
    >
      <Tabs.Screen name="Shipments" component={OperatorNavigator} options={{ tabBarLabel: t.tabs.shipments }} />
      <Tabs.Screen name="Drivers" component={DriversNavigator} options={{ tabBarLabel: t.tabs.drivers }} />
      <Tabs.Screen name="Settings" component={SettingsNavigator} options={{ tabBarLabel: t.tabs.settings }} />
    </Tabs.Navigator>
  );
}

export function RootNavigator() {
  const { state, retry } = useAuth();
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

  if (DRIVER_MODE) {
    return (
      <NavigationContainer ref={driverNavigation} theme={navigationTheme}>
        <DriverProvider>
          <DriverSide />
        </DriverProvider>
      </NavigationContainer>
    );
  }

  if (state.status === "loading") return <LoadingView label={`Starting ${PROJECT.displayName}...`} />;
  if (state.status === "error") return <ErrorView message={state.message} onRetry={retry} />;

  return (
    <NavigationContainer theme={navigationTheme}>
      <MainTabs />
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  headerLeft: { flexDirection: "row", alignItems: "center" },
});
