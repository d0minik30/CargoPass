/**
 * web/components/FieldRow.tsx
 *
 * What: one shipment field on the Review screen: label (English · Romanian SPV term), the value as
 *       a text input, a pick list or plain text, and the backend's check for that field under it.
 * Why:  the operator sees each problem next to the field that has it. Text is kept as a draft
 *       while typing and handed back on blur, so the screen saves once per edit, not per keystroke.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { CheckLevel, FieldCheck } from "../../types";
import { AppTextField } from "../../components/AppTextField";
import { focusRing } from "../../components/focusRing";
import { useWebStrings } from "../i18n/useWebStrings";
import { useLang } from "../../i18n/LanguageContext";

const LOOK: Record<CheckLevel, { icon: keyof typeof Ionicons.glyphMap; word: string }> = {
  error: { icon: "close-circle", word: "Error" },
  warning: { icon: "warning", word: "Warning" },
  ok: { icon: "checkmark-circle", word: "OK" },
};

/** The check to show beside `field`: its worst one, or none. */
export const checkFor = (checks: FieldCheck[], field: string): FieldCheck | undefined =>
  (["error", "warning", "ok"] as const).map((level) => checks.find((c) => c.field === field && c.level === level)).find(Boolean);

/** One check as icon + words; `label` names the field when the line stands away from it. */
export function CheckLine({ check, label }: { check: FieldCheck; label?: string | null }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const { icon } = LOOK[check.level];
  const word = check.level === "ok" ? "OK" : t.fields[check.level];
  const tint = { error: colors.danger, warning: colors.warning, ok: colors.success }[check.level];
  const text = label ? `${label}: ${check.message}` : check.message;
  return (
    <View style={styles.check} accessibilityRole="text" accessibilityLabel={`${word}: ${text}`}>
      <Ionicons name={icon} size={iconSize.sm} color={tint} />
      <Text style={[styles.checkText, { color: check.level === "ok" ? colors.textMuted : colors.text }]}>{text}</Text>
    </View>
  );
}

interface FieldRowProps {
  label: string;
  roLabel?: string;
  value: string;
  check?: FieldCheck;
  /** Called with the typed text on blur (only when it differs from what was last sent), or with the picked option's value. Leave out for read-only. */
  onChange?: (v: string) => void;
  hint?: string;
  /** Shows a pick list instead of a text input. */
  options?: { value: string; label: string }[];
  /** Where the value came from, shown on the label line (see ReviewScreen's sourceTag). */
  source?: React.ReactNode;
}

export function FieldRow({ label, roLabel, value, check, onChange, hint, options, source }: FieldRowProps) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const lang = useLang();
  const [draft, setDraft] = useState(value);
  // Hints and OK notes are help: shown while the operator is in the field, or when the field has a problem.
  const [focused, setFocused] = useState(false);
  const problem = check?.level === "error" || check?.level === "warning";
  // Last text handed back: typing the old value again after a refused save still sends it.
  const sent = useRef(value);
  // The server's value wins after a save; a failed save leaves `value` as it was, so the typed text stays.
  useEffect(() => {
    setDraft(value);
    sent.current = value;
  }, [value]);
  const commit = () => {
    if (draft === sent.current) return;
    sent.current = draft;
    onChange?.(draft);
  };

  // In Romanian the ANAF form term alone; in English both, so the operator can match the SPV form.
  const fullLabel = roLabel ? (lang === "ro" ? roLabel : `${label} · ${roLabel}`) : label;
  const tint = check?.level === "error" ? colors.danger : check?.level === "warning" ? colors.warning : undefined;
  const labelText = (
    <View style={styles.labelRow}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{fullLabel}</Text>
      {source}
    </View>
  );

  return (
    <View style={styles.row}>
      {options ? (
        <View style={styles.gapXs}>
          {labelText}
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={fullLabel}>
            {options.map((option) => {
              const on = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => !on && onChange?.(option.value)}
                  disabled={!onChange}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityState={{ checked: on, disabled: !onChange }}
                  style={(state) => [styles.chip, on ? { backgroundColor: colors.primary, borderColor: colors.primary } : { backgroundColor: colors.surface, borderColor: tint ?? colors.border }, focusRing(state, colors.text)]}
                >
                  {on ? <Ionicons name="checkmark" size={iconSize.sm} color={colors.onPrimary} /> : null}
                  <Text style={[styles.chipLabel, { color: on ? colors.onPrimary : colors.text }]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : onChange ? (
        <AppTextField label={fullLabel} labelAccessory={source} value={draft} onChangeText={setDraft} onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); commit(); }} style={tint ? { borderColor: tint } : undefined} />
      ) : (
        <View style={styles.gapXs}>
          {labelText}
          <Text style={[styles.value, { color: colors.text }]}>{value || t.fields.notSet}</Text>
        </View>
      )}
      {hint && (focused || problem) ? <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text> : null}
      {check && (problem || focused) ? <CheckLine check={check} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs },
  gapXs: { gap: spacing.xs },
  labelRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.sm },
  label: { fontFamily: fontFamily.semibold, fontSize: fontSize.small, lineHeight: lineHeight.small },
  value: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  hint: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  chipLabel: { fontFamily: fontFamily.medium, fontSize: fontSize.body },
  check: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
  checkText: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small },
});
