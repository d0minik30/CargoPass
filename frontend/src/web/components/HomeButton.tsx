/**
 * web/components/HomeButton.tsx
 *
 * What: the CargoPass wordmark at the top left of the office header: a small yellow pass (the UIT
 *       ticket the driver carries, with its notches) and the name. Tapping it goes Home.
 * Why:  one tap back to the Inbox from anywhere, and the product's own mark on every office screen.
 */
import React from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { PROJECT } from "../../config/project";
import { focusRing } from "../../components/focusRing";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, plateColors, radius, roadColors, spacing } from "../../theme/tokens";
import { useWebStrings } from "../i18n/useWebStrings";
import { NARROW_HEADER } from "./OfficeHeader";

export function HomeButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const { width } = useWindowDimensions();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${PROJECT.displayName}, ${t.common.home}`}
      style={(state) => [styles.button, { backgroundColor: state.pressed ? colors.primarySoft : "transparent" }, focusRing(state, colors.text)]}
    >
      <PassMark notchColor={colors.surface} />
      {/* A phone-wide window keeps only the mark, so the header's menu does not run over the wordmark. */}
      {width >= NARROW_HEADER ? <Text style={[styles.label, { color: colors.text }]}>{PROJECT.displayName}</Text> : null}
    </Pressable>
  );
}

/** A tiny UIT pass: sign-yellow card, EU-blue edge, a notch on each side. */
function PassMark({ notchColor }: { notchColor: string }) {
  return (
    <View style={styles.pass} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.passEdge} />
      <View style={[styles.notch, styles.notchTop, { backgroundColor: notchColor }]} />
      <View style={[styles.notch, styles.notchBottom, { backgroundColor: notchColor }]} />
      <View style={styles.passLines}>
        <View style={styles.passLine} />
        <View style={[styles.passLine, styles.passLineShort]} />
      </View>
    </View>
  );
}

const PASS_W = 26;
const PASS_H = 18;
const NOTCH = 6;

const styles = StyleSheet.create({
  button: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, marginLeft: spacing.sm, borderRadius: radius.md },
  label: { fontFamily: fontFamily.semibold, fontSize: fontSize.title, letterSpacing: -0.2 },
  pass: { width: PASS_W, height: PASS_H, borderRadius: 3, backgroundColor: roadColors.sign, overflow: "hidden", flexDirection: "row", transform: [{ rotate: "-8deg" }] },
  passEdge: { width: 5, backgroundColor: plateColors.band },
  notch: { position: "absolute", left: PASS_W * 0.62, width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2 },
  notchTop: { top: -NOTCH / 2 },
  notchBottom: { bottom: -NOTCH / 2 },
  passLines: { flex: 1, justifyContent: "center", gap: 2, paddingLeft: 3 },
  passLine: { width: 9, height: 2, backgroundColor: roadColors.onSign },
  passLineShort: { width: 5 },
});
