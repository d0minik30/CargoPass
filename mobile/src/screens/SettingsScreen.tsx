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
import { resetDemo } from "../services/shipments";
import { useTheme, type ThemeMode } from "../theme/ThemeContext";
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
  const { signOut } = useAuth();
  const user = useCurrentUser();
  const [signingOut, setSigningOut] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  return (
    <Screen scroll>
      <Card title="Account">
        <Row label="Email" value={user.email} />
        <Row label="Role" value={user.role} />
      </Card>

      <Card title="Server">
        <Row label="API URL" value={API_BASE_URL} />
        {!API_USES_HTTPS ? <Banner tone="warning" message="Plain HTTP: development only, on a trusted network." /> : null}
      </Card>

      <Card title="Appearance">
        <View style={styles.segments} accessibilityRole="radiogroup">
          {THEME_OPTIONS.map((option) => {
            const selected = option.mode === mode;
            return (
              <Pressable
                key={option.mode}
                accessibilityRole="radio"
                accessibilityLabel={`${option.label} theme`}
                accessibilityState={{ checked: selected }}
                onPress={() => setMode(option.mode)}
                style={({ pressed }) => [
                  styles.segment,
                  { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface },
                  pressed && { opacity: pressedStyle.opacity, transform: [{ scale: pressedStyle.scale }] },
                ]}
              >
                <Text style={[styles.segmentText, { color: selected ? colors.primary : colors.text }]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card title="Demo data">
        {resetDone ? <Banner tone="info" message="Demo data reset." /> : null}
        {confirmReset ? (
          <>
            <Text style={[styles.value, { color: colors.text }]}>Replace all shipments with the demo set?</Text>
            <AppButton
              label="Reset demo data"
              icon="refresh"
              variant="danger"
              onPress={() => {
                resetDemo();
                setConfirmReset(false);
                setResetDone(true);
              }}
            />
            <AppButton label="Keep current data" variant="secondary" onPress={() => setConfirmReset(false)} />
          </>
        ) : (
          <AppButton
            label="Reset demo data"
            icon="refresh"
            variant="secondary"
            onPress={() => {
              setResetDone(false);
              setConfirmReset(true);
            }}
          />
        )}
      </Card>

      <AppButton
        label="Log out"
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
        <Text style={[styles.debugText, { color: colors.textMuted }]}>Developer tools: AI Playground</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
