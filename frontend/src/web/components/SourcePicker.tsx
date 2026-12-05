/**
 * web/components/SourcePicker.tsx
 *
 * What: the "Who sent it?" choice (Office / Buyer / Supplier / Carrier) for a paper or an e-mail.
 *       Folded to one line ("Sent by: Office · Change"): it is nearly always the office.
 * Why:  the operator records where each input came from (FRONTEND-CHANGES §2); Capture and the
 *       transport e-mail box ask the same question the same way.
 */
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { OfficeSource } from "../services/shipments";
import { useWebStrings } from "../i18n/useWebStrings";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, radius, spacing } from "../../theme/tokens";
import { focusRing } from "../../components/focusRing";

const OPTIONS: { value: OfficeSource }[] = [
  { value: "office" },
  { value: "buyer" },
  { value: "supplier" },
  { value: "carrier" },
];

export function SourcePicker({ value, onChange, about }: { value: OfficeSource; onChange: (v: OfficeSource) => void; about: string }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <View style={styles.folded}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{t.sources.sentBy(t.sources.option[value])}</Text>
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t.sources.whoSentThe(about)}
          style={(state) => [styles.link, focusRing(state, colors.text)]}>
          <Text style={[styles.linkText, { color: colors.text }]}>{t.sources.change}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.chips}>
      <Text style={[styles.label, { color: colors.text }]}>{t.sources.whoSent}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={t.sources.whoSentThe(about)}>
        {OPTIONS.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t.sources.option[o.value]}
              style={(state) => [styles.chip, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : { backgroundColor: colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}>
              <Text style={[styles.chipLabel, { color: on ? colors.onPrimary : colors.text }]}>{t.sources.option[o.value]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  folded: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  // The link keeps a 48 px touch area; only the text is small.
  link: { minHeight: MIN_TOUCH_SIZE, justifyContent: "center", paddingHorizontal: spacing.xs },
  linkText: { fontFamily: fontFamily.medium, fontSize: fontSize.body, textDecorationLine: "underline" },
  label: { fontFamily: fontFamily.regular, fontSize: fontSize.body },
  chip: { minHeight: MIN_TOUCH_SIZE, justifyContent: "center", paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  chipLabel: { fontFamily: fontFamily.medium, fontSize: fontSize.body },
});
