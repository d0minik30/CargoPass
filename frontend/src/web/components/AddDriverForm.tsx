/**
 * web/components/AddDriverForm.tsx
 *
 * What: a name field and "Add driver": the office adds a driver (POST /drivers), errors under the field;
 *       `onAdded` gets the driver's login code, for the parent to show once (DriverCodeBox).
 * Why:  the backend starts with no drivers (FRONTEND-CHANGES §8); without one nothing can be approved.
 *       Settings shows it on the Drivers card, Review opens it under the driver picker.
 */
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { errorMessage } from "../../services/apiClient";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, spacing } from "../../theme/tokens";
import type { DriverWithCode } from "../../types";
import { useWebStrings } from "../i18n/useWebStrings";
import { createDriver } from "../services/shipments";

export function AddDriverForm({ onAdded, onCancel }: { onAdded: (driver: DriverWithCode) => void; onCancel?: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings().drivers;
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = name.trim().length;

  const add = async () => {
    if (busy) return;
    if (length < 2 || length > 80) return setError(t.nameLength);
    setBusy(true);
    setError(null);
    try {
      const driver = await createDriver(name);
      setName("");
      onAdded(driver);
    } catch (caught) {
      setError(`${t.couldNotAdd}: ${errorMessage(caught)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.gap}>
      <AppTextField label={t.name} value={name} onChangeText={(v) => { setName(v); setError(null); }} maxLength={80} autoComplete="off" onSubmitEditing={() => void add()} />
      {error ? <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      <View style={styles.actions}>
        <AppButton label={t.add} icon="person-add-outline" loading={busy} disabled={!length || busy} onPress={() => void add()} />
        {onCancel ? <AppButton label={t.cancel} variant="ghost" disabled={busy} onPress={onCancel} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  error: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
