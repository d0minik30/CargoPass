/**
 * screens/operator/ShipmentDetailScreen.tsx
 *
 * What: placeholder, filled in by a later task.
 */
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Screen } from "../../components/Screen";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, spacing } from "../../theme/tokens";

export function ShipmentDetailScreen() {
  const { colors } = useTheme();
  return (
    <Screen>
      <Text style={[styles.title, { color: colors.text }]}>Shipment</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.heading, lineHeight: lineHeight.heading, padding: spacing.lg },
});
