/**
 * components/AppButton.tsx
 *
 * What: the app's button, in four looks (primary, secondary, danger, ghost).
 * Why:  one button component = consistent look, a guaranteed 48 dp touch
 *       target and correct accessibility info (role, disabled, busy).
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { LARGE_TOUCH_SIZE, MIN_TOUCH_SIZE, disabledOpacity, fontFamily, fontSize, iconSize, pressed as pressedStyle, radius, spacing } from "../theme/tokens";
import { useTheme } from "../theme/ThemeContext";

type Variant = "primary" | "secondary" | "danger" | "ghost";

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Shows a spinner and blocks presses (prevents double submits). */
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  /** "large": 76 dp high, for the driver's main action. */
  size?: "normal" | "large";
}

export function AppButton({ label, onPress, variant = "primary", icon, loading = false, disabled = false, style, accessibilityHint, size = "normal" }: AppButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;

  const background = { primary: colors.primary, secondary: colors.surface, danger: colors.danger, ghost: "transparent" }[variant];
  const foreground = { primary: colors.onPrimary, secondary: colors.text, danger: colors.onDanger, ghost: colors.primary }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        size === "large" && { minHeight: LARGE_TOUCH_SIZE },
        { backgroundColor: background, opacity: inactive ? disabledOpacity : pressed ? pressedStyle.opacity : 1 },
        pressed && !inactive && { transform: [{ scale: pressedStyle.scale }] },
        variant === "ghost" && pressed && { backgroundColor: colors.primarySoft },
        variant === "secondary" && { borderWidth: 1, borderColor: colors.border },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={iconSize.md} color={foreground} /> : null}
          <Text style={[styles.label, { color: foreground }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MIN_TOUCH_SIZE,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  label: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body + 2, letterSpacing: 0.8, textTransform: "uppercase" },
});
