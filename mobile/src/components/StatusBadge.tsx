/**
 * components/StatusBadge.tsx
 *
 * What: a shipment's status as icon + word on a tinted pill.
 * Why:  status is never colour alone; the operator and driver screens share one look.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, radius, spacing, type Palette } from "../theme/tokens";
import type { ShipmentStatus } from "../types";

type Tone = "neutral" | "info" | "warning" | "success" | "danger";

/** `expired` is derived from the UIT; `waiting` / `papers` are the driver's view of anything before "declared". */
export type BadgeStatus = ShipmentStatus | "expired" | "waiting" | "papers" | "noUit";

const STATUS: Record<BadgeStatus, { label: string; icon: keyof typeof Ionicons.glyphMap; tone: Tone }> = {
  draft: { label: "Draft", icon: "document-outline", tone: "neutral" },
  needs_review: { label: "Needs review", icon: "alert-circle", tone: "warning" },
  ready: { label: "Ready to send", icon: "checkmark-circle-outline", tone: "info" },
  submitted: { label: "Sent to ANAF", icon: "time-outline", tone: "info" },
  declared: { label: "Declared", icon: "shield-checkmark", tone: "success" },
  delivered: { label: "Delivered", icon: "cube", tone: "success" },
  closed: { label: "Closed", icon: "lock-closed", tone: "neutral" },
  expired: { label: "UIT expired", icon: "close-circle", tone: "danger" },
  waiting: { label: "Waiting for UIT", icon: "hourglass-outline", tone: "neutral" },
  papers: { label: "Papers sent", icon: "paper-plane-outline", tone: "info" },
  noUit: { label: "No UIT needed", icon: "checkmark-circle-outline", tone: "success" },
};

const toneColours = (c: Palette, tone: Tone) =>
  ({
    neutral: { bg: c.background, fg: c.textMuted },
    info: { bg: c.primarySoft, fg: c.primary },
    warning: { bg: c.warningSoft, fg: c.warning },
    success: { bg: c.successSoft, fg: c.success },
    danger: { bg: c.dangerSoft, fg: c.danger },
  })[tone];

export function StatusBadge({ status }: { status: BadgeStatus }) {
  const { colors } = useTheme();
  const { label, icon, tone } = STATUS[status];
  const { bg, fg } = toneColours(colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} accessibilityRole="text" accessibilityLabel={`Status: ${label}`}>
      <Ionicons name={icon} size={iconSize.sm} color={fg} />
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm },
  label: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.small + 1, letterSpacing: 0.6, textTransform: "uppercase" },
});
