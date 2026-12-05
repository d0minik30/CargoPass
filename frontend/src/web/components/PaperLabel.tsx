/**
 * web/components/PaperLabel.tsx
 *
 * What: the small muted line saying where a document came from ("From the supplier · ana@x.ro · 14:32").
 * Why:  the operator should know which papers came from the truck, the supplier or the office.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { paperLabel } from "../logic/sources";
import { useWebStrings } from "../i18n/useWebStrings";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, spacing } from "../../theme/tokens";
import type { ShipmentDocument } from "../../types";

export function PaperLabel({ document }: { document: ShipmentDocument }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const label = paperLabel(document, t.sources);
  return (
    <View style={styles.row} accessibilityRole="text" accessibilityLabel={label}>
      <Ionicons name="paper-plane-outline" size={iconSize.sm} color={colors.textMuted} />
      <Text style={[styles.text, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  text: { flexShrink: 1, fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
