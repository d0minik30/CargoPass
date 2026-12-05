/**
 * app/i18n/LanguageContext.tsx
 *
 * What: the driver app's language (Romanian or English): starts from the phone's language, a tap on
 *       the RO | EN switch changes it, and the choice is kept on the phone.
 * Why:  drivers are Romanian. Shared parts (badge, countdown, error views) read `useStrings()`, which
 *       is English outside this provider, so the operator web app stays English.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { storageKey } from "../../services/pane";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, radius, spacing } from "../../theme/tokens";
import { STRINGS, en, type Lang, type Strings } from "./strings";

const KEY = storageKey("driver", "lang");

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

/** The texts to show: the driver's language inside the driver app, English elsewhere. */
export function useStrings(): Strings {
  return useContext(LanguageContext)?.s ?? en;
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
        <View key={code} style={[styles.option, lang === code && { backgroundColor: colors.primary }]}>
          <Text style={[styles.code, { color: lang === code ? colors.onPrimary : colors.textMuted }]}>{code.toUpperCase()}</Text>
        </View>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: "row", borderWidth: 1, borderRadius: radius.pill, padding: 2, minHeight: MIN_TOUCH_SIZE - spacing.md, alignItems: "center", marginHorizontal: spacing.sm },
  option: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  code: { fontFamily: fontFamily.semibold, fontSize: fontSize.small },
});
