/**
 * components/FromDriver.tsx
 *
 * What: the small "From the driver" mark beside a document the driver photographed on the road.
 * Why:  the operator should know which papers came from the truck and which from the office.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, spacing } from "../theme/tokens";

export function FromDriver() {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="text" accessibilityLabel="From the driver">
      <Ionicons name="phone-portrait-outline" size={iconSize.sm} color={colors.textMuted} />
      <Text style={[styles.text, { color: colors.textMuted }]}>From the driver</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  text: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
