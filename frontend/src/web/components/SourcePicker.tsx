/**
 * web/components/SourcePicker.tsx
 *
 * What: the "Who sent it?" choice (Office / Buyer / Supplier / Carrier) for a paper or an e-mail.
 * Why:  the operator records where each input came from (FRONTEND-CHANGES §2); Capture and the
 *       transport e-mail box ask the same question the same way.
 */
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { OfficeSource } from "../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, radius, spacing } from "../../theme/tokens";
import { focusRing } from "../../components/focusRing";

const OPTIONS: { value: OfficeSource; label: string }[] = [
  { value: "office", label: "Office" },
  { value: "buyer", label: "Buyer" },
  { value: "supplier", label: "Supplier" },
  { value: "carrier", label: "Carrier" },
];

export function SourcePicker({ value, onChange, about }: { value: OfficeSource; onChange: (v: OfficeSource) => void; about: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.chips}>
      <Text style={[styles.label, { color: colors.text }]}>Who sent it?</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={`Who sent the ${about}?`}>
        {OPTIONS.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={o.label}
              style={(state) => [styles.chip, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : { backgroundColor: colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}>
              <Text style={[styles.chipLabel, { color: on ? colors.onPrimary : colors.text }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  label: { fontFamily: fontFamily.regular, fontSize: fontSize.body },
  chip: { minHeight: MIN_TOUCH_SIZE, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  chipLabel: { fontFamily: fontFamily.medium, fontSize: fontSize.body },
});
