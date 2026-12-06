/**
 * web/components/BackButton.tsx
 *
 * What: the back arrow in the office header, next to the CargoPass wordmark. Shown only when there
 *       is a screen to go back to (not on the Inbox, nor on a page opened directly by its link).
 * Why:  the wordmark took the stack's own back arrow's place; one step back is still the common move.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { focusRing } from "../../components/focusRing";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, iconSize, radius, spacing } from "../../theme/tokens";
import { useWebStrings } from "../i18n/useWebStrings";

export function BackButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t.common.back}
      style={(state) => [styles.button, { backgroundColor: state.pressed ? colors.primarySoft : "transparent" }, focusRing(state, colors.text)]}
    >
      <Ionicons name="arrow-back" size={iconSize.md} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: MIN_TOUCH_SIZE, height: MIN_TOUCH_SIZE, alignItems: "center", justifyContent: "center", marginLeft: spacing.sm, borderRadius: radius.md },
});
