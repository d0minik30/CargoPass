/**
 * components/Screen.tsx
 *
 * What: the outer wrapper of every screen: themed background, safe-area
 *       padding (notch, gesture bar) and optional scrolling.
 * Why:  every screen gets the same margins and keyboard behaviour.
 */
import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type RefreshControlProps } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { spacing } from "../theme/tokens";
import { useTheme } from "../theme/ThemeContext";

interface ScreenProps {
  children: React.ReactNode;
  /** Wrap the content in a ScrollView (for forms and long pages). */
  scroll?: boolean;
  /** Screens under a navigation header should not add top padding again. */
  edges?: Edge[];
  refreshControl?: React.ReactElement<RefreshControlProps>;
  /** Lets a scrolling screen move to one of its parts (e.g. Review jumps to the document viewer). */
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
}

export function Screen({ children, scroll = false, edges = ["left", "right", "bottom"], refreshControl, scrollRef }: ScreenProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]} edges={edges}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            refreshControl={refreshControl}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={styles.fill}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrollContent: { padding: spacing.lg, gap: spacing.lg, flexGrow: 1 },
});
