/**
 * screens/SettingsScreen.tsx
 *
 * What: who is logged in, which server the app uses, the light/dark choice,
 *       reset of the demo data, logout, and a low-key link to the team's
 *       debug playground.
 * Why:  the first thing to check when a demo misbehaves: wrong server address.
 */
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../components/AppButton";
import { Card } from "../components/Card";
import { Screen } from "../components/Screen";
import { Banner } from "../components/StateViews";
import { API_BASE_URL, API_USES_HTTPS } from "../config/api";
import type { SettingsProps } from "../navigation/types";
import { useAuth, useCurrentUser } from "../services/AuthContext";
import { useTheme, type ThemeMode } from "../theme/ThemeContext";
import { useWebStrings } from "../web/i18n/useWebStrings";
import { LanguageSwitch } from "../i18n/LanguageContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, fontWeight, lineHeight, pressed as pressedStyle, radius, spacing } from "../theme/tokens";

const THEME_OPTIONS: Array<{ mode: ThemeMode; label: string }> = [
  { mode: "system", label: "System" },
  { mode: "light", label: "Light" },
  { mode: "dark", label: "Dark" },
];

function Row({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <Text selectable style={[styles.value, { color: colors.text }]}>
        {value}
      </Text>
    </View>
  );
}

export function SettingsScreen({ navigation }: SettingsProps) {
  const { colors, mode, setMode } = useTheme();
  const t = useWebStrings();
  const { signOut } = useAuth();
  const user = useCurrentUser();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Screen scroll>
      <Card title={t.settings.account}>
        <Row label={t.settings.email} value={user.email} />
        <Row label={t.settings.role} value={user.role} />
      </Card>

      <Card title={t.settings.server}>
        <Row label="API URL" value={API_BASE_URL} />
        {!API_USES_HTTPS ? <Banner tone="warning" message={t.settings.plainHttp} /> : null}
      </Card>

      <Card title={t.settings.language}>
        <View style={styles.langRow}>
          <LanguageSwitch />
        </View>
      </Card>

      <Card title={t.settings.appearance}>
        <View style={styles.segments} accessibilityRole="radiogroup">
          {THEME_OPTIONS.map((option) => {
            const selected = option.mode === mode;
            return (
              <Pressable
                key={option.mode}
                accessibilityRole="radio"
                accessibilityLabel={t.settings.themeLabel(t.settings.theme[option.mode])}
                accessibilityState={{ checked: selected }}
                onPress={() => setMode(option.mode)}
                style={({ pressed }) => [
                  styles.segment,
                  { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface },
                  pressed && { opacity: pressedStyle.opacity, transform: [{ scale: pressedStyle.scale }] },
                ]}
              >
                <Text style={[styles.segmentText, { color: selected ? colors.primary : colors.text }]}>{t.settings.theme[option.mode]}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card title={t.settings.reset}>
        <Text selectable style={[styles.value, { color: colors.text }]}>{t.settings.resetHow}</Text>
      </Card>

      <AppButton
        label={t.settings.logOut}
        icon="log-out-outline"
        variant="danger"
        loading={signingOut}
        onPress={() => {
          setSigningOut(true);
          void signOut();
        }}
      />

      {/* Team debug tool, kept low-key and out of the demo. */}
      <Pressable accessibilityRole="link" onPress={() => navigation.navigate("AiPlayground")} style={styles.debugLink}>
        <Text style={[styles.debugText, { color: colors.textMuted }]}>{t.settings.devTools}</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  langRow: { alignItems: "flex-start" },
  debugLink: { minHeight: MIN_TOUCH_SIZE, alignItems: "center", justifyContent: "center" },
  debugText: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small, textDecorationLine: "underline" },
  row: { gap: 2 },
  label: { fontSize: fontSize.small, lineHeight: lineHeight.small },
  value: { fontSize: fontSize.body, lineHeight: lineHeight.body },
  segments: { flexDirection: "row", gap: spacing.sm },
  segment: {
    flex: 1,
    minHeight: MIN_TOUCH_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: radius.md,
  },
  segmentText: { fontSize: fontSize.body, fontWeight: fontWeight.semibold },
});
