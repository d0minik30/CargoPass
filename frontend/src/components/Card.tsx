/**
 * components/Card.tsx
 *
 * What: a rounded surface that groups related content, with an optional title.
 * Why:  the main visual building block of the detail and settings screens.
 */
import React from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { fontSize, fontWeight, radius, spacing } from "../theme/tokens";
import { useTheme } from "../theme/ThemeContext";

interface CardProps {
  title?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Card({ title, children, style }: CardProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textMuted }]}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.small, fontWeight: fontWeight.bold, letterSpacing: 0.8, textTransform: "uppercase" },
});
