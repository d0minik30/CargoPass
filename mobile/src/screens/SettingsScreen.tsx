/**
 * screens/SettingsScreen.tsx
 *
 * What: who is logged in, which server and AI model the app uses
 *       (GET /ai/health), the light/dark choice, and logout.
 * Why:  the first thing to check when a demo misbehaves: wrong server
 *       address, or the model server is not running.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../components/AppButton";
import { Card } from "../components/Card";
import { Screen } from "../components/Screen";
import { Banner } from "../components/StateViews";
import { API_BASE_URL, API_USES_HTTPS } from "../config/api";
import { useAuth, useCurrentUser } from "../services/AuthContext";
import { getAiHealth } from "../services/ai";
import { errorMessage } from "../services/apiClient";
import { useTheme, type ThemeMode } from "../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontSize, fontWeight, lineHeight, pressed as pressedStyle, radius, spacing } from "../theme/tokens";
import type { AiHealth } from "../types";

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

export function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const { signOut } = useAuth();
  const user = useCurrentUser();
  const [health, setHealth] = useState<AiHealth | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const checkAi = useCallback(async () => {
    setChecking(true);
    setHealthError(null);
    try {
      setHealth(await getAiHealth());
    } catch (caught) {
      setHealthError(errorMessage(caught));
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkAi();
  }, [checkAi]);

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

      <Card title="AI">
        {health ? (
          <>
            <Row label="Provider" value={health.provider} />
            <Row label="Model" value={health.model} />
            <Row label="Reachable" value={health.reachable ? "yes" : "no - is the model server running?"} />
          </>
        ) : null}
        {healthError ? <Banner tone="danger" message={healthError} /> : null}
        <AppButton label="Check again" icon="refresh" variant="secondary" loading={checking} onPress={() => void checkAi()} />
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
    </Screen>
  );
}

const styles = StyleSheet.create({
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
