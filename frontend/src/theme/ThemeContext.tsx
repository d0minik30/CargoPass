/**
 * theme/ThemeContext.tsx
 *
 * What: gives every component the current colours via `useTheme()`, and
 *       the light/dark/system preference via `setMode`.
 * Why:  the theme follows the phone's setting by default; Settings can force
 *       light or dark. The preference is not a secret, so AsyncStorage is fine.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform, useColorScheme } from "react-native";
import { PROJECT } from "../config/project";
import { calmDarkPalette, calmLightPalette, darkPalette, lightPalette, type Palette } from "./tokens";
import { isDriverMode } from "../services/pane";

/** The office web app wears the Calm Workspace look; the driver app (phone or ?pane=driver) the road-sign one. */
const OPERATOR_WEB = Platform.OS === "web" && !isDriverMode(Platform.OS, location.search);
const [LIGHT, DARK] = OPERATOR_WEB ? [calmLightPalette, calmDarkPalette] : [lightPalette, darkPalette];

export type ThemeMode = "system" | "light" | "dark";

interface Theme {
  colors: Palette;
  isDark: boolean;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const STORAGE_KEY = `${PROJECT.slug}.themeMode`;
const isThemeMode = (value: unknown): value is ThemeMode => value === "system" || value === "light" || value === "dark";

const ThemeContext = createContext<Theme>({ colors: lightPalette, isDark: false, mode: "system", setMode: () => undefined });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme(); // "light" | "dark" | null
  const [mode, setModeState] = useState<ThemeMode>("system");

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (isThemeMode(stored)) setModeState(stored);
      })
      .catch(() => undefined); // unreadable -> keep following the system
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const theme = useMemo<Theme>(() => {
    const isDark = (mode === "system" ? systemScheme : mode) === "dark";
    return { colors: isDark ? DARK : LIGHT, isDark, mode, setMode };
  }, [mode, systemScheme, setMode]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
