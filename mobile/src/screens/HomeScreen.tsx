/**
 * screens/HomeScreen.tsx
 *
 * What: the list of items: loading / empty / error states, pull to refresh
 *       and a "New" button. Tapping a row opens the item.
 * Why:  the skeleton of the app's main screen. On theme day replace the row
 *       layout; the data flow (load on focus, refresh, states) can stay.
 */
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useLayoutEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../components/AppButton";
import { EmptyView, ErrorView, LoadingView } from "../components/StateViews";
import type { ItemsListProps } from "../navigation/types";
import { errorMessage } from "../services/apiClient";
import { listItems } from "../services/items";
import { useTheme } from "../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontSize, fontWeight, iconSize, lineHeight, pressed as pressedStyle, radius, spacing } from "../theme/tokens";
import type { Item } from "../types";

const formatUpdated = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export function HomeScreen({ navigation }: ItemsListProps) {
  const { colors } = useTheme();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await listItems());
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, []);

  // Reload whenever the screen comes back into view (e.g. after editing).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <AppButton label="New" icon="add" variant="ghost" onPress={() => navigation.navigate("ItemDetail", {})} />
      ),
    });
  }, [navigation]);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (items === null && error) return <ErrorView message={error} onRetry={() => void load()} />;
  if (items === null) return <LoadingView />;

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerStyle={items.length === 0 ? styles.emptyContainer : styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      ListEmptyComponent={
        <EmptyView
          title="Nothing here yet"
          hint="Your items show up here."
          action={{ label: "Create the first item", icon: "add", onPress: () => navigation.navigate("ItemDetail", {}) }}
        />
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.title}, status ${item.status}, updated ${formatUpdated(item.updatedAt)}`}
          onPress={() => navigation.navigate("ItemDetail", { itemId: item.id })}
          style={({ pressed }) => [
            styles.row,
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && { opacity: pressedStyle.opacity, transform: [{ scale: pressedStyle.scale }] },
          ]}
        >
          <View style={styles.text}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>Updated {formatUpdated(item.updatedAt)}</Text>
          </View>
          <View style={[styles.status, { backgroundColor: colors.primarySoft }]}>
            <Text style={[styles.statusText, { color: colors.primary }]}>{item.status}</Text>
          </View>
          <Ionicons name="chevron-forward" size={iconSize.sm} color={colors.textMuted} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.sm },
  emptyContainer: { flexGrow: 1 },
  row: {
    minHeight: MIN_TOUCH_SIZE + spacing.xl,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: fontSize.body, lineHeight: lineHeight.body, fontWeight: fontWeight.semibold },
  meta: { fontSize: fontSize.small, lineHeight: lineHeight.small },
  status: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill },
  statusText: { fontSize: fontSize.small, fontWeight: fontWeight.semibold },
});
