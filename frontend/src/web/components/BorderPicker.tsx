/**
 * web/components/BorderPicker.tsx
 *
 * What: the border crossing on Review as a field with a dropdown: tap it, type part of the name, the code or
 *       the country (diacritics optional), pick from the short list. Enter picks the first match, Esc closes.
 * Why:  38 crossings as buttons were hard to scan; a search finds "Borș 2 - A3" in two keystrokes.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { FieldCheck } from "../../types";
import { focusRing } from "../../components/focusRing";
import { BORDER_CROSSINGS, crossingLabel, searchCrossings } from "../logic/borderCrossings";
import { useWebStrings } from "../i18n/useWebStrings";
import { CheckLine } from "./FieldRow";

interface Props {
  label: string;
  value: number | null;
  onChange: (code: number) => void;
  check?: FieldCheck;
  /** Where the value came from, on the label line. */
  source?: React.ReactNode;
}

export function BorderPicker({ label, value, onChange, check, source }: Props) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const chosen = BORDER_CROSSINGS.find(([code]) => code === value);
  const shown = value === null ? t.review.pickCrossing : chosen ? crossingLabel(chosen) : `Code ${value}`;
  const problem = check?.level === "error" || check?.level === "warning";
  const tint = check?.level === "error" ? colors.danger : check?.level === "warning" ? colors.warning : colors.border;
  const hits = searchCrossings(query);

  const close = () => { setOpen(false); setQuery(""); };
  const pick = (code: number) => {
    close();
    if (code !== value) onChange(code);
  };

  return (
    <View style={styles.row}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
        {source}
      </View>
      <Pressable onPress={() => (open ? close() : setOpen(true))} accessibilityRole="button" accessibilityLabel={`${label}: ${shown}`}
        accessibilityState={{ expanded: open }}
        style={(state) => [styles.field, { backgroundColor: colors.surface, borderColor: open ? colors.primary : tint }, focusRing(state, colors.text)]}>
        <Text style={[styles.value, { color: value === null ? colors.textMuted : colors.text }]} numberOfLines={1}>{shown}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={iconSize.sm} color={colors.textMuted} />
      </Pressable>
      {open ? (
        <View style={[styles.menu, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.search, { borderColor: colors.border }]}>
            <Ionicons name="search" size={iconSize.sm} color={colors.textMuted} />
            <TextInput autoFocus value={query} onChangeText={setQuery} placeholder={t.review.searchCrossing} placeholderTextColor={colors.textMuted}
              accessibilityLabel={t.review.searchCrossing} style={[styles.input, { color: colors.text }]}
              onSubmitEditing={() => hits[0] && pick(hits[0][0])}
              onKeyPress={(e) => { if (e.nativeEvent.key === "Escape") close(); }} />
          </View>
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {hits.length === 0 ? <Text style={[styles.empty, { color: colors.textMuted }]}>{t.review.noCrossing}</Text> : null}
            {hits.map((c) => {
              const on = c[0] === value;
              return (
                <Pressable key={c[0]} onPress={() => pick(c[0])} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={(state) => [styles.option, (state.pressed || on) && { backgroundColor: colors.primarySoft }, focusRing(state, colors.text)]}>
                  <Text style={[styles.value, { color: on ? colors.primary : colors.text }]}>{crossingLabel(c)}</Text>
                  {on ? <Ionicons name="checkmark" size={iconSize.sm} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      {check && problem ? <CheckLine check={check} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs },
  labelRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.sm },
  label: { fontFamily: fontFamily.semibold, fontSize: fontSize.small, lineHeight: lineHeight.small },
  field: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md },
  value: { flex: 1, fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  menu: { borderWidth: 1, borderRadius: radius.md, overflow: "hidden" },
  search: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderBottomWidth: 1 },
  input: { flex: 1, minHeight: MIN_TOUCH_SIZE, fontFamily: fontFamily.regular, fontSize: fontSize.body },
  list: { maxHeight: 280 },
  option: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.md },
  empty: { padding: spacing.md, fontFamily: fontFamily.regular, fontSize: fontSize.small },
});
