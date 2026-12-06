/**
 * components/RouteLine.tsx
 *
 * What: the route of a declaration as a small road: the red-white barrier of the border crossing
 *       where the goods enter Romania, a dashed lane, and the pin of the delivery town.
 *         ┃▬▬ Borș 2 - A3  - - - - - - ▶  ● Oradea
 * Why:  for an intra-EU purchase ANAF's route starts at the border crossing (PTF), not at the
 *       supplier: the picture says so without a word of explanation.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, roadColors, spacing } from "../theme/tokens";

export function RouteLine({ from, to, size = "md", fromIsBorder = true }: { from: string; to: string; size?: "md" | "lg"; fromIsBorder?: boolean }) {
  const { colors } = useTheme();
  const text = size === "lg" ? styles.textLg : styles.text;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${from} → ${to}`}>
      <View style={styles.end}>
        {fromIsBorder ? <Barrier /> : <View style={[styles.dot, { borderColor: colors.text }]} />}
        <Text style={[text, { color: colors.text }]} numberOfLines={2}>{from}</Text>
      </View>
      <View style={styles.lane}>
        <View style={[styles.dashes, { borderColor: colors.textMuted }]} />
        <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textMuted} />
      </View>
      <View style={styles.end}>
        <Ionicons name="location" size={size === "lg" ? iconSize.md : iconSize.sm} color={colors.text} />
        <Text style={[text, { color: colors.text }]} numberOfLines={2}>{to}</Text>
      </View>
    </View>
  );
}

/** A border-crossing boom barrier: a post and a red-white striped arm. */
export function Barrier() {
  const { colors } = useTheme();
  return (
    <View style={styles.barrier} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.post, { backgroundColor: colors.text }]} />
      <View style={[styles.arm, { borderColor: colors.text }]}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.stripe, { backgroundColor: i % 2 === 0 ? roadColors.barrierRed : roadColors.barrierWhite }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  end: { flexDirection: "row", alignItems: "center", gap: spacing.xs, flexShrink: 1 },
  text: { fontFamily: fontFamily.semibold, fontSize: fontSize.body, lineHeight: lineHeight.body },
  textLg: { fontFamily: fontFamily.semibold, fontSize: fontSize.title + 2, lineHeight: lineHeight.title + 2 },
  lane: { flexGrow: 1, flexShrink: 0, minWidth: 40, flexDirection: "row", alignItems: "center" },
  dashes: { flex: 1, borderTopWidth: 2, borderStyle: "dashed" },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  barrier: { flexDirection: "row", alignItems: "flex-end", height: 16 },
  post: { width: 3, height: 16, borderRadius: 1 },
  arm: { flexDirection: "row", height: 5, marginBottom: 8, borderWidth: 0.5 },
  stripe: { width: 5, height: "100%" },
});
