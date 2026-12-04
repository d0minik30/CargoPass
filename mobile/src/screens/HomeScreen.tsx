/**
 * screens/HomeScreen.tsx
 *
 * What: the list of items: loading / empty / error states, pull to refresh
 *       and a "New" button. Tapping a row opens the item.
 * Why:  the skeleton of the app's main screen. On theme day replace the row
 *       layout; the data flow (load on focus, refresh, states) can stay.
 */
import { useFocusEffect } from "@react-navigation/native";
import React, { useCallback, useLayoutEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../components/AppButton";
import { EmptyView, ErrorView, LoadingView } from "../components/StateViews";
import type { ItemsListProps } from "../navigation/types";
import { errorMessage } from "../services/apiClient";
import { listItems } from "../services/items";
import { useTheme } from "../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontSize, radius, spacing } from "../theme/tokens";
import type { Item } from "../types";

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
      ListEmptyComponent={<EmptyView title="Nothing here yet" hint='Tap "New" to create the first item.' />}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.title}, status ${item.status}`}
          onPress={() => navigation.navigate("ItemDetail", { itemId: item.id })}
          style={({ pressed }) => [
            styles.row,
            { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {item.title}
          </Text>
          <View style={[styles.status, { backgroundColor: colors.primarySoft }]}>
            <Text style={[styles.statusText, { color: colors.primary }]}>{item.status}</Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.sm },
  emptyContainer: { flexGrow: 1 },
  row: {
    minHeight: MIN_TOUCH_SIZE + spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  title: { flex: 1, fontSize: fontSize.body, fontWeight: "600" },
  status: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill },
  statusText: { fontSize: fontSize.small, fontWeight: "600" },
});
