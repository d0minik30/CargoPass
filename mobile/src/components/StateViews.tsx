/**
 * components/StateViews.tsx
 *
 * What: the three "nothing to show yet" views - loading, empty and error -
 *       plus a small inline banner for messages.
 * Why:  every screen that loads data must handle all three states; sharing
 *       the views keeps them consistent and never leaves a blank screen.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { fontSize, radius, spacing } from "../theme/tokens";
import { useTheme } from "../theme/ThemeContext";
import { AppButton } from "./AppButton";

export function LoadingView({ label = "Loading..." }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[styles.text, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

interface EmptyViewProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  hint?: string;
}

export function EmptyView({ icon = "file-tray-outline", title, hint }: EmptyViewProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={56} color={colors.textMuted} />
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {hint ? <Text style={[styles.text, { color: colors.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.center} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={56} color={colors.danger} />
      <Text style={[styles.title, { color: colors.text }]}>Could not load</Text>
      <Text style={[styles.text, { color: colors.textMuted }]}>{message}</Text>
      {onRetry ? <AppButton label="Try again" icon="refresh" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

type BannerTone = "info" | "warning" | "danger";

const BANNER_ICONS: Record<BannerTone, keyof typeof Ionicons.glyphMap> = {
  info: "information-circle",
  warning: "warning",
  danger: "close-circle",
};

/** A coloured message box, e.g. a form error or a connection warning. */
export function Banner({ tone, title, message }: { tone: BannerTone; title?: string; message: string }) {
  const { colors } = useTheme();
  const palette = {
    info: { background: colors.primarySoft, text: colors.primary },
    warning: { background: colors.warningSoft, text: colors.warning },
    danger: { background: colors.dangerSoft, text: colors.danger },
  }[tone];

  return (
    <View style={[styles.banner, { backgroundColor: palette.background }]} accessibilityRole={tone === "danger" ? "alert" : "text"}>
      <Ionicons name={BANNER_ICONS[tone]} size={22} color={palette.text} />
      <View style={styles.bannerText}>
        {title ? <Text style={[styles.bannerTitle, { color: palette.text }]}>{title}</Text> : null}
        <Text style={[styles.bannerMessage, { color: colors.text }]}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  title: { fontSize: fontSize.title, fontWeight: "700", textAlign: "center" },
  text: { fontSize: fontSize.body, textAlign: "center", lineHeight: 22 },
  banner: { flexDirection: "row", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, alignItems: "flex-start" },
  bannerText: { flex: 1, gap: 2 },
  bannerTitle: { fontSize: fontSize.body, fontWeight: "700" },
  bannerMessage: { fontSize: fontSize.small + 1, lineHeight: 20 },
});
