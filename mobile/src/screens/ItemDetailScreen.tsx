/**
 * screens/ItemDetailScreen.tsx
 *
 * What: view and edit one item (title, status), or delete it. Opened
 *       without an `itemId` it creates a new item instead.
 * Why:  the skeleton of a detail screen. Theme-specific fields go into
 *       `item.data` until they deserve real columns.
 */
import React, { useEffect, useLayoutEffect, useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import { AppButton } from "../components/AppButton";
import { AppTextField } from "../components/AppTextField";
import { Card } from "../components/Card";
import { Screen } from "../components/Screen";
import { Banner, ErrorView, LoadingView } from "../components/StateViews";
import type { ItemDetailProps } from "../navigation/types";
import { errorMessage } from "../services/apiClient";
import { createItem, deleteItem, getItem, updateItem } from "../services/items";
import { useTheme } from "../theme/ThemeContext";
import { fontSize } from "../theme/tokens";
import type { Item } from "../types";

/** Same rule as the backend: 1-32 lowercase letters, digits, - or _. */
const STATUS_PATTERN = /^[a-z0-9_-]{1,32}$/;

export function ItemDetailScreen({ navigation, route }: ItemDetailProps) {
  const { colors } = useTheme();
  const itemId = route.params.itemId;
  const creating = itemId === undefined;

  const [item, setItem] = useState<Item | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("open");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: creating ? "New item" : "Item" });
  }, [navigation, creating]);

  useEffect(() => {
    if (creating) return;
    getItem(itemId)
      .then((loaded) => {
        setItem(loaded);
        setTitle(loaded.title);
        setStatus(loaded.status);
      })
      .catch((caught: unknown) => setLoadError(errorMessage(caught)));
  }, [creating, itemId]);

  const valid = title.trim().length > 0 && STATUS_PATTERN.test(status);

  const save = async (): Promise<void> => {
    if (!valid || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (creating) {
        await createItem({ title: title.trim(), status });
      } else {
        setItem(await updateItem(itemId, { title: title.trim(), status }));
      }
      navigation.goBack();
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  };

  const confirmDelete = (): void => {
    if (creating) return;
    Alert.alert("Delete this item?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteItem(itemId)
            .then(() => navigation.goBack())
            .catch((caught: unknown) => setError(errorMessage(caught)));
        },
      },
    ]);
  };

  if (loadError) return <ErrorView message={loadError} onRetry={() => navigation.goBack()} />;
  if (!creating && item === null) return <LoadingView />;

  return (
    <Screen scroll>
      <Card>
        <AppTextField label="Title" value={title} onChangeText={setTitle} maxLength={200} showCounter />
        <AppTextField
          label="Status (e.g. open, done)"
          value={status}
          onChangeText={(text) => setStatus(text.toLowerCase())}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={32}
        />
        {!STATUS_PATTERN.test(status) ? (
          <Text style={[styles.hint, { color: colors.danger }]}>Use lowercase letters, digits, - or _.</Text>
        ) : null}
      </Card>

      {item ? (
        <Text style={[styles.hint, { color: colors.textMuted }]}>
          Created {new Date(item.createdAt).toLocaleString()} · updated {new Date(item.updatedAt).toLocaleString()}
        </Text>
      ) : null}

      {error ? <Banner tone="danger" message={error} /> : null}
      <AppButton label={creating ? "Create" : "Save"} icon="save-outline" loading={saving} disabled={!valid} onPress={() => void save()} />
      {!creating ? <AppButton label="Delete" icon="trash-outline" variant="danger" onPress={confirmDelete} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: fontSize.small },
});
