/**
 * web/components/HomeButton.tsx
 *
 * What: a "Home" text button for the top left of the office header.
 * Why:  one tap back to the Inbox from anywhere, without hunting for the tab bar.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { focusRing } from "../../components/focusRing";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, radius, spacing } from "../../theme/tokens";
import { useWebStrings } from "../i18n/useWebStrings";

export function HomeButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t.common.home}
      style={(state) => [styles.button, { backgroundColor: state.pressed ? colors.primarySoft : "transparent" }, focusRing(state, colors.text)]}
    >
      <Ionicons name="home-outline" size={iconSize.sm} color={colors.primary} />
      <Text style={[styles.label, { color: colors.primary }]}>{t.common.home}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.md, marginLeft: spacing.sm, borderRadius: radius.md },
  label: { fontFamily: fontFamily.semibold, fontSize: fontSize.body + 1 },
});
