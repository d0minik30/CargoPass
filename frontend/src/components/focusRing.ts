/**
 * components/focusRing.ts
 *
 * What: the keyboard focus ring for raw Pressables (tabs, chips, rows).
 * Why:  react-native-web passes `focused` to Pressable style functions but draws no ring of its own;
 *       native never sets it, so this is web-only by construction.
 */
import type { PressableStateCallbackType, ViewStyle } from "react-native";

export const focusRing = (state: PressableStateCallbackType, color: string): ViewStyle | null =>
  (state as { focused?: boolean }).focused ? { outlineColor: color, outlineStyle: "solid", outlineWidth: 2, outlineOffset: 2 } : null;
