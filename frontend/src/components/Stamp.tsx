/**
 * components/Stamp.tsx
 *
 * What: a rubber-stamp mark: capitals in a double frame, a little crooked, in one ink colour.
 *         ╔═════════════════════╗
 *         ║ VALID · ANAF XSD v2 ║   (rotated a few degrees)
 *         ╚═════════════════════╝
 * Why:  customs and transport papers are stamped; a stamp says "checked, official" faster than a
 *       green tick, and it marks the moments that matter (schema valid, UIT issued, closed).
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { fontFamily, fontSize, radius, spacing } from "../theme/tokens";

export function Stamp({ label, detail, color, tilt = -3 }: { label: string; detail?: string; color: string; tilt?: number }) {
  return (
    <View style={[styles.outer, { borderColor: color, transform: [{ rotate: `${tilt}deg` }] }]} accessible accessibilityLabel={detail ? `${label}, ${detail}` : label}>
      <View style={[styles.inner, { borderColor: color }]}>
        <Text style={[styles.label, { color }]}>{label}</Text>
        {detail ? <Text style={[styles.detail, { color }]}>{detail}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { alignSelf: "flex-start", borderWidth: 2.5, borderRadius: radius.sm, padding: 2, opacity: 0.92 },
  inner: { borderWidth: 1, borderRadius: radius.sm - 1, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, alignItems: "center" },
  label: { fontFamily: fontFamily.mono, fontSize: fontSize.body, letterSpacing: 2, textTransform: "uppercase" },
  detail: { fontFamily: fontFamily.mono, fontSize: fontSize.small - 2, letterSpacing: 1, textTransform: "uppercase" },
});
