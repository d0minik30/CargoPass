/**
 * App.tsx
 *
 * What: the root of the mobile app. It only stacks the "providers" in the
 *       right order and shows the navigator.
 *
 *   SafeAreaProvider      screen insets (notch, gesture bar)
 *   ThemeProvider         light / dark colours + saved preference
 *   AuthProvider          who is logged in
 *   RootNavigator         the screens
 *
 * Why this order: each provider may use the ones above it.
 * The Barlow fonts load first; if they fail, the app runs on system fonts.
 */
import { Barlow_400Regular, Barlow_500Medium, Barlow_600SemiBold, Barlow_700Bold } from "@expo-google-fonts/barlow";
import { BarlowCondensed_600SemiBold, BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { AuthProvider } from "./src/services/AuthContext";
import { ThemeProvider, useTheme } from "./src/theme/ThemeContext";

/** Status-bar icons must be light on a dark background and the reverse. */
function ThemedStatusBar() {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? "light" : "dark"} />;
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
  });
  if (!fontsLoaded && !fontError) return null; // the splash screen stays up meanwhile

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
          <ThemedStatusBar />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
