/**
 * app/screens/DriverPickerScreen.tsx
 *
 * What: the driver side's first page, "Who's driving?": the names from GET /drivers,
 *       one big button each (the screen title comes from the navigator header). A tap keeps that driver on this device and opens My trips.
 * Why:  drivers have no login; picking a name is the only step before their trips.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyView, ErrorView, LoadingView } from "../../components/StateViews";
import { errorMessage } from "../../services/apiClient";
import { useDriver } from "../services/DriverContext";
import { listDrivers } from "../services/driver";
import { useStrings } from "../../i18n/LanguageContext";
import { useTheme } from "../../theme/ThemeContext";
import { LARGE_TOUCH_SIZE, MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, pressed as pressedStyle, radius, spacing } from "../../theme/tokens";
import type { Driver } from "../../types";
import { DRIVER_MAX_WIDTH } from "./MyTripsScreen";

export function DriverPickerScreen() {
  const { colors } = useTheme();
  // Android draws under the button bar: keep the last item (e.g. "Add CMR / aviz photo") above it.
  const { bottom } = useSafeAreaInsets();
  const { pick } = useDriver();
  const s = useStrings();
  const [drivers, setDrivers] = useState<Driver[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDrivers(await listDrivers());
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const choose = async (driver: Driver): Promise<void> => {
    setPicking(driver.id);
    try {
      await pick(driver);
    } catch (caught) {
      setError(errorMessage(caught));
      setPicking(null);
    }
  };

  if (error && !drivers) return <ErrorView message={error} onRetry={() => void load()} />;
  if (!drivers) return <LoadingView label={s.picker.loading} />;

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.list, { paddingBottom: spacing.lg + bottom }]}
      data={drivers}
      keyExtractor={(driver) => driver.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={[styles.hint, { color: colors.textMuted }]}>{s.picker.hint}</Text>
          {error ? <Text style={[styles.hint, { color: colors.danger }]}>{error}</Text> : null}
        </View>
      }
      ListEmptyComponent={
        <EmptyView icon="people-outline" title={s.picker.emptyTitle} hint={s.picker.emptyHint} action={{ label: s.picker.checkAgain, icon: "refresh", onPress: () => void load() }} />
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() => void choose(item)}
          disabled={picking !== null}
          accessibilityRole="button"
          accessibilityLabel={s.picker.iAm(item.name)}
          accessibilityHint={s.picker.opensTrips}
          accessibilityState={{ busy: picking === item.id, disabled: picking !== null }}
          style={({ pressed }) => [
            styles.row,
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && { transform: [{ scale: pressedStyle.scale }] },
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Ionicons name="person" size={iconSize.md} color={colors.onPrimary} />
          </View>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {item.name}
          </Text>
          <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center", flexGrow: 1 },
  header: { gap: spacing.sm, marginBottom: spacing.sm },
  hint: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  row: { minHeight: LARGE_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderRadius: radius.md, padding: spacing.lg },
  avatar: { width: MIN_TOUCH_SIZE, height: MIN_TOUCH_SIZE, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  name: { flex: 1, fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 2, lineHeight: lineHeight.title },
});
