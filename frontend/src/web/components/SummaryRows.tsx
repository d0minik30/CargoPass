/**
 * web/components/SummaryRows.tsx
 *
 * What: read-only "label   value" lines for one Review card that is not being edited.
 * Why:  fields that check out are shown short and quiet; only problems get an input at the top.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, spacing } from "../../theme/tokens";
import type { CheckLevel } from "../../types";
import { useWebStrings } from "../i18n/useWebStrings";

export interface SummaryRow { label: string; value: string | null; level?: CheckLevel }

export function SummaryRows({ rows }: { rows: SummaryRow[] }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  return (
    <View style={styles.list}>
      {rows.map(({ label, value, level }) => {
        const tint = level === "error" ? colors.danger : level === "warning" ? colors.warning : null;
        const empty = value === null || value.trim() === "";
        return (
          <View key={label} style={styles.row}>
            <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
            <View style={styles.valueRow}>
              {tint ? <Ionicons name={level === "error" ? "close-circle" : "warning"} size={iconSize.sm} color={tint}
                accessibilityLabel={t.fields[level === "error" ? "error" : "warning"]} /> : null}
              <Text style={[styles.value, { color: empty ? colors.textMuted : colors.text }]}>{empty ? t.fields.notSet : value}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  row: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md },
  label: { width: 140, fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.body },
  valueRow: { flex: 1, minWidth: 140, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  value: { flexShrink: 1, fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
