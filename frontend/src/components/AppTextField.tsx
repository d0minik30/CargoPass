/**
 * components/AppTextField.tsx
 *
 * What: a labelled text input with an optional character counter.
 * Why:  consistent form fields with a visible label (better for
 *       accessibility than placeholder-only inputs).
 */
import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { MIN_TOUCH_SIZE, fontSize, fontWeight, radius, spacing } from "../theme/tokens";
import { useTheme } from "../theme/ThemeContext";

interface AppTextFieldProps extends TextInputProps {
  label: string;
  /** Shows "12 / 200" under the field when set together with maxLength. */
  showCounter?: boolean;
  /** Small extra next to the label, e.g. where the value came from. */
  labelAccessory?: React.ReactNode;
}

export function AppTextField({ label, labelAccessory, showCounter = false, style, multiline, value, maxLength, onFocus, onBlur, ...inputProps }: AppTextFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      {labelAccessory ? (
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
          {labelAccessory}
        </View>
      ) : (
        <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      )}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        value={value}
        maxLength={maxLength}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          { backgroundColor: colors.surface, borderColor: focused ? colors.primary : colors.border, color: colors.text },
          focused && styles.focused,
          multiline && styles.multiline,
          style,
        ]}
        {...inputProps}
      />
      {showCounter && maxLength ? (
        <Text style={[styles.counter, { color: colors.textMuted }]}>
          {(value ?? "").length} / {maxLength}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  labelRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.sm },
  label: { fontSize: fontSize.small, fontWeight: fontWeight.semibold },
  input: {
    minHeight: MIN_TOUCH_SIZE,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: fontSize.body,
  },
  // Thicker border instead of a glow: Android has no focus shadow.
  focused: { borderWidth: 2, paddingHorizontal: spacing.md - 1, paddingVertical: spacing.md - 1 },
  multiline: { minHeight: 140, textAlignVertical: "top" },
  counter: { fontSize: fontSize.small, textAlign: "right" },
});
