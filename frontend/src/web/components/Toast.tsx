/**
 * web/components/Toast.tsx
 *
 * What: a short note at the bottom of the screen ("Kovács István added") that goes away by itself.
 * Why:  the office sees that a change worked without a dialog to close. The parent places it over
 *       its screen (absolute, bottom) and clears `message` in `onHide`.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";

const SHOW_MS = 3000;

export function Toast({ message, onHide }: { message: string | null; onHide: () => void }) {
  const { colors } = useTheme();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onHide, SHOW_MS);
    return () => clearTimeout(timer);
  }, [message, onHide]);
  if (!message) return null;
  return (
    <View style={styles.wrap} pointerEvents="none">
      <View style={[styles.toast, { backgroundColor: colors.text }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Ionicons name="checkmark-circle" size={iconSize.sm} color={colors.surface} />
        <Text style={[styles.text, { color: colors.surface }]}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: spacing.lg, right: spacing.lg, bottom: spacing.lg, alignItems: "center" },
  toast: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.md, maxWidth: 480 },
  text: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
