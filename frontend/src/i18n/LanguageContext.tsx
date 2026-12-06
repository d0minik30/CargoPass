/**
 * i18n/LanguageContext.tsx
 *
 * What: the app's language (Romanian or English) for both sides: starts from the phone's / browser's
 *       language, a tap on the RO | EN switch changes it, and the choice is kept per side (each
 *       `?pane=` of the presentation page has its own).
 * Why:  drivers and office staff are Romanian. Word lists: `app/i18n/strings.ts` (driver + shared
 *       parts, `useStrings()`), `web/i18n/strings.ts` (operator, `useWebStrings()`).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { paneFromSearch, storageKey } from "../services/pane";
import { useTheme } from "../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, spacing } from "../theme/tokens";
import { STRINGS, en, type Lang, type Strings } from "../app/i18n/strings";

// The phone app is the driver side; on the web each pane (operator / driver) keeps its own choice.
const KEY = storageKey(Platform.OS === "web" ? paneFromSearch(location.search) : "driver", "lang");

/** Romanian when the phone is set to Romanian, else English. */
function phoneLang(): Lang {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith("ro") ? "ro" : "en";
  } catch {
    return "en";
  }
}

interface LanguageValue {
  lang: Lang;
  s: Strings;
  setLang: (lang: Lang) => void;
}

const LanguageContext = createContext<LanguageValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(phoneLang);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        if (saved === "en" || saved === "ro") setLangState(saved);
      })
      .catch(() => undefined); // unreadable: keep the phone's language
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    void AsyncStorage.setItem(KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ lang, s: STRINGS[lang], setLang }), [lang, setLang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** Driver and shared texts in the chosen language (English when no provider, e.g. in tests). */
export function useStrings(): Strings {
  return useContext(LanguageContext)?.s ?? en;
}

/** The chosen language, for word lists of their own (the operator app's). */
export function useLang(): Lang {
  return useContext(LanguageContext)?.lang ?? "en";
}

/** "RO | EN" for a header; one tap switches to the other language. */
export function LanguageSwitch() {
  const { colors } = useTheme();
  const value = useContext(LanguageContext);
  if (!value) return null;
  const { lang, s, setLang } = value;
  return (
    <Pressable
      onPress={() => setLang(lang === "ro" ? "en" : "ro")}
      accessibilityRole="button"
      accessibilityLabel={s.switchLabel}
      hitSlop={spacing.sm}
      style={({ pressed }) => [styles.switch, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
    >
      {(["ro", "en"] as const).map((code) => (
        // The key has `lang`, so a tap draws both halves anew: on Android an updated background loses its rounded corners.
        <View key={`${code}-${lang}`} style={[styles.option, lang === code && { backgroundColor: colors.primary }]}>
          <Text style={[styles.code, { color: lang === code ? colors.onPrimary : colors.textMuted }]}>{code.toUpperCase()}</Text>
        </View>
      ))}
    </Pressable>
  );
}

// Fixed heights with a radius of half the height: Android draws radius.pill (999) on a small view as a square.
const OPTION_HEIGHT = MIN_TOUCH_SIZE - 8;

const styles = StyleSheet.create({
  switch: { flexDirection: "row", borderWidth: 1, borderRadius: MIN_TOUCH_SIZE / 2, padding: 3, height: MIN_TOUCH_SIZE, alignItems: "center", marginHorizontal: spacing.sm },
  option: { width: spacing.xxl + spacing.md, height: OPTION_HEIGHT, alignItems: "center", justifyContent: "center", borderRadius: OPTION_HEIGHT / 2, overflow: "hidden" }, // same width for RO and EN
  code: { fontFamily: fontFamily.semibold, fontSize: fontSize.small },
});
