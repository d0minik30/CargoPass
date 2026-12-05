/**
 * App.tsx
 *
 * What: the root of the mobile app. It only stacks the "providers" in the
 *       right order and shows the navigator.
 *
 *   SafeAreaProvider      screen insets (notch, gesture bar)
 *   ThemeProvider         light / dark colours + saved preference
 *   LanguageProvider      Romanian or English (both sides)
 *   AuthProvider          who the office side acts as
 *   RootNavigator         the screens
 *
 * Why this order: each provider may use the ones above it.
 * The fonts (Overpass, Inter) load first; if they fail, the app runs on system fonts.
 */
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from "@expo-google-fonts/inter";
import { Overpass_400Regular, Overpass_500Medium, Overpass_600SemiBold } from "@expo-google-fonts/overpass";
import { OverpassMono_600SemiBold } from "@expo-google-fonts/overpass-mono";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { AuthProvider } from "./src/services/AuthContext";
import { LanguageProvider } from "./src/i18n/LanguageContext";
import { ThemeProvider, useTheme } from "./src/theme/ThemeContext";

/** Status-bar icons must be light on a dark background and the reverse. */
function ThemedStatusBar() {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? "light" : "dark"} />;
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Overpass_400Regular,
    Overpass_500Medium,
    Overpass_600SemiBold,
    OverpassMono_600SemiBold,
    // The office web's font (theme/look.ts).
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });
  if (!fontsLoaded && !fontError) return null; // the splash screen stays up meanwhile

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <RootNavigator />
            <ThemedStatusBar />
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
