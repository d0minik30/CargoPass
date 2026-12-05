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
import { useStrings } from "../app/i18n/LanguageContext";

type Tone = "neutral" | "info" | "warning" | "success" | "danger";

/** `expired` is derived from the UIT; `waiting` / `papers` are the driver's view of anything before "declared". */
export type BadgeStatus = ShipmentStatus | "expired" | "waiting" | "papers" | "noUit";

const STATUS: Record<BadgeStatus, { icon: keyof typeof Ionicons.glyphMap; tone: Tone }> = {
  draft: { icon: "document-outline", tone: "neutral" },
  needs_review: { icon: "alert-circle", tone: "warning" },
  ready: { icon: "checkmark-circle-outline", tone: "info" },
  submitted: { icon: "time-outline", tone: "info" },
  declared: { icon: "shield-checkmark", tone: "success" },
  delivered: { icon: "cube", tone: "success" },
  closed: { icon: "lock-closed", tone: "neutral" },
  expired: { icon: "close-circle", tone: "danger" },
  waiting: { icon: "hourglass-outline", tone: "neutral" },
  papers: { icon: "paper-plane-outline", tone: "info" },
  noUit: { icon: "checkmark-circle-outline", tone: "success" },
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
  const s = useStrings(); // Romanian on the driver side, English elsewhere
  const { icon, tone } = STATUS[status];
  const label = s.badge[status];
  const { bg, fg } = toneColours(colors, tone);
  return (
    <View style={[styles.badge, { backgroundColor: bg }]} accessibilityRole="text" accessibilityLabel={s.badge.status(label)}>
      <Ionicons name={icon} size={iconSize.sm} color={fg} />
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm },
  label: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.small + 1, letterSpacing: 0.6, textTransform: "uppercase" },
});
