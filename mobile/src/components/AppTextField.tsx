/**
 * components/AppTextField.tsx
 *
 * What: a labelled text input with an optional character counter.
 * Why:  consistent form fields with a visible label (better for
 *       accessibility than placeholder-only inputs).
 */
import React from "react";
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { MIN_TOUCH_SIZE, fontSize, radius, spacing } from "../theme/tokens";
import { useTheme } from "../theme/ThemeContext";

interface AppTextFieldProps extends TextInputProps {
  label: string;
  /** Shows "12 / 200" under the field when set together with maxLength. */
  showCounter?: boolean;
}

export function AppTextField({ label, showCounter = false, style, multiline, value, maxLength, ...inputProps }: AppTextFieldProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        value={value}
        maxLength={maxLength}
        style={[
          styles.input,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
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
  label: { fontSize: fontSize.small, fontWeight: "600" },
  input: {
    minHeight: MIN_TOUCH_SIZE,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: fontSize.body,
  },
  multiline: { minHeight: 140, textAlignVertical: "top" },
  counter: { fontSize: fontSize.small, textAlign: "right" },
});
