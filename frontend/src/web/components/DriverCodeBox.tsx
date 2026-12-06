/**
 * web/components/DriverCodeBox.tsx
 *
 * What: the driver's login code, shown once after "Add driver" or "New code":
 *         LOGIN CODE FOR IONESCU MIHAI
 *         K7QM-4TXP
 *         Give it to the driver: they type it once in the CargoPass app. It is shown only now.
 * Why:  the server keeps only a hash of the code, so this is the one moment the office can read it.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, radius, roadColors, spacing } from "../../theme/tokens";
import { useWebStrings } from "../i18n/useWebStrings";

export function DriverCodeBox({ name, code, onDone }: { name: string; code: string; onDone: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings().drivers;
  return (
    <View style={[styles.box, { borderColor: colors.text }]} accessibilityLiveRegion="polite">
      <Text style={[styles.label, { color: colors.textMuted }]}>{t.codeFor(name)}</Text>
      <Text selectable style={styles.code} accessibilityLabel={`${t.codeFor(name)}: ${code.split("").join(" ")}`}>{code}</Text>
      <Text style={[styles.text, { color: colors.text }]}>{t.codeHint}</Text>
      <AppButton label={t.codeDone} icon="checkmark" variant="secondary" onPress={onDone} style={styles.start} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 2, borderStyle: "dashed", borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  label: { fontFamily: fontFamily.semibold, fontSize: fontSize.small, letterSpacing: 1.2, textTransform: "uppercase" },
  code: {
    alignSelf: "flex-start", fontFamily: fontFamily.mono, fontSize: fontSize.heading, lineHeight: lineHeight.heading, letterSpacing: 3,
    color: roadColors.onSign, backgroundColor: roadColors.sign, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.sm,
  },
  text: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  start: { alignSelf: "flex-start" },
});
