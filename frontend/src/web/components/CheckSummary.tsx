/**
 * web/components/CheckSummary.tsx
 *
 * What: the top of the Review screen: whether this shipment needs a UIT (and why), and how many
 *       errors and warnings its checks found.
 * Why:  the operator knows at a glance if there is anything to fix before approving.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { Shipment } from "../../types";
import { Card } from "../../components/Card";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function CheckSummary({ shipment }: { shipment: Shipment }) {
  const { colors } = useTheme();
  const errors = shipment.checks.filter((c) => c.level === "error").length;
  const warnings = shipment.checks.filter((c) => c.level === "warning").length;
  const need = shipment.declarationNeeded;
  const tag = need === null ? "UIT not worked out yet" : need.required ? "UIT required" : "No UIT needed";

  return (
    <Card>
      <View style={styles.inline}>
        <View style={[styles.tag, need?.required ? { backgroundColor: colors.accent } : { backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }]}>
          <Ionicons name={need?.required ? "document-text" : "document-outline"} size={iconSize.sm} color={need?.required ? colors.onAccent : colors.text} />
          <Text style={[styles.tagLabel, { color: need?.required ? colors.onAccent : colors.text }]}>{tag}</Text>
        </View>
      </View>
      {need ? <Text style={[styles.reason, { color: colors.textMuted }]}>{need.reason}</Text> : null}
      <View style={styles.inline}>
        {errors + warnings === 0 ? (
          <Count icon="checkmark-circle" tint={colors.success} label="No problems found" />
        ) : (
          <>
            {errors ? <Count icon="close-circle" tint={colors.danger} label={plural(errors, "error")} /> : null}
            {warnings ? <Count icon="warning" tint={colors.warning} label={plural(warnings, "warning")} /> : null}
          </>
        )}
      </View>
    </Card>
  );
}

function Count({ icon, tint, label }: { icon: keyof typeof Ionicons.glyphMap; tint: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.count}>
      <Ionicons name={icon} size={iconSize.md} color={tint} />
      <Text style={[styles.countLabel, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.lg },
  tag: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm },
  tagLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.small + 1, letterSpacing: 0.6, textTransform: "uppercase" },
  reason: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  count: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  countLabel: { fontFamily: fontFamily.semibold, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
