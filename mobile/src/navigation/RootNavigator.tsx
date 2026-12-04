/**
 * navigation/RootNavigator.tsx
 *
 * What: decides which screens exist:
 *
 *         not logged in  ->  auth stack: Login
 *         logged in      ->  tabs: Home (items list -> item detail) | AI | Settings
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
import { HomeScreen } from "../screens/HomeScreen";
import { ItemDetailScreen } from "../screens/ItemDetailScreen";
import { LoginScreen } from "../screens/LoginScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { useAuth } from "../services/AuthContext";
import { useTheme } from "../theme/ThemeContext";
import type { AuthStackParamList, HomeStackParamList, MainTabParamList } from "./types";

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();

function HomeNavigator() {
  return (
    <HomeStack.Navigator>
      <HomeStack.Screen name="ItemsList" component={HomeScreen} options={{ title: PROJECT.displayName }} />
      <HomeStack.Screen name="ItemDetail" component={ItemDetailScreen} />
    </HomeStack.Navigator>
  );
}

const TAB_ICONS: Record<keyof MainTabParamList, keyof typeof Ionicons.glyphMap> = {
  Home: "home-outline",
  Ai: "sparkles-outline",
  Settings: "settings-outline",
};

function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ color, size }) => <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />,
      })}
    >
      {/* The Home stack has its own header. */}
      <Tabs.Screen name="Home" component={HomeNavigator} options={{ headerShown: false }} />
      <Tabs.Screen name="Ai" component={AiPlaygroundScreen} options={{ title: "AI" }} />
      <Tabs.Screen name="Settings" component={SettingsScreen} />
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
      {state.status === "signedIn" ? <MainTabs key={state.user.id} /> : <AuthNavigator />}
    </NavigationContainer>
  );
}
