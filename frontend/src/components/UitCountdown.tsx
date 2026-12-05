/**
 * components/UitCountdown.tsx
 *
 * What: "15 DAYS LEFT" + "Valid until 18 Dec 2026", amber at 2 days, red at 1, then EXPIRED.
 * Why:  an expired UIT is the most common e-Transport fine; the driver and the office
 *       must see the same count.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../theme/tokens";
import { uitValidity } from "../utils/uitValidity";
import { useStrings } from "../app/i18n/LanguageContext";


export function UitCountdown({ startDate, validityDays }: { startDate: string; validityDays: number }) {
  const { colors } = useTheme();
  const s = useStrings(); // Romanian on the driver side, English elsewhere
  const formatDay = (date: Date): string => date.toLocaleDateString(s.locale, { day: "numeric", month: "short", year: "numeric" });
  const { daysLeft, expired, notStarted, lastValidDay } = uitValidity(startDate, validityDays);

  const tone = expired || daysLeft <= 1 ? "danger" : daysLeft <= 2 ? "warning" : "normal";
  const { bg, fg } = {
    normal: { bg: colors.surface, fg: colors.text },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];

  const headline = expired ? s.countdown.expired : notStarted ? s.countdown.starts(formatDay(new Date(startDate.slice(0, 10) + "T00:00:00"))) : s.countdown.daysLeft(daysLeft);
  const detail = expired ? s.countdown.wasValidUntil(formatDay(lastValidDay)) : s.countdown.validUntil(formatDay(lastValidDay));

  return (
    <View style={[styles.box, { backgroundColor: bg }]} accessibilityRole="text" accessibilityLabel={`UIT: ${headline}. ${detail}.`}>
      <Ionicons name={expired ? "close-circle" : tone === "normal" ? "time-outline" : "warning"} size={iconSize.lg} color={fg} />
      <View style={styles.text}>
        <Text style={[styles.headline, { color: fg }]}>{headline}</Text>
        <Text style={[styles.detail, { color: fg }]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.sm },
  text: { flex: 1 },
  headline: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 4, lineHeight: lineHeight.title + 4, textTransform: "uppercase", letterSpacing: 0.5 },
  detail: { fontFamily: fontFamily.medium, fontSize: fontSize.small, lineHeight: lineHeight.small },
});
