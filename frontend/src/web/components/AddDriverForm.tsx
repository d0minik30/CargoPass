/**
 * web/components/AddDriverForm.tsx
 *
 * What: a name field, the truck plate (required) and "Add driver": the office adds a driver (POST /drivers),
 *       errors under the fields;
 *       `onAdded` gets the driver's login code, for the parent to show once (DriverCodeBox).
 * Why:  the backend starts with no drivers (FRONTEND-CHANGES §8); without one nothing can be approved.
 *       The Drivers screen shows it, Review opens it under the driver picker.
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
import { isPlate } from "../../app/screens/tripState";

export function AddDriverForm({ onAdded, onCancel }: { onAdded: (driver: DriverWithCode) => void; onCancel?: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings().drivers;
  const [name, setName] = useState("");
  const [plate, setPlate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = name.trim().length;

  const add = async () => {
    if (busy) return;
    if (length < 2 || length > 80) return setError(t.nameLength);
    if (!isPlate(plate)) return setError(t.plateRequired);
    setBusy(true);
    setError(null);
    try {
      const driver = await createDriver(name, plate);
      setName("");
      setPlate("");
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
      <AppTextField label={t.plate} value={plate} onChangeText={(v) => { setPlate(v); setError(null); }} maxLength={30} autoCapitalize="characters" autoCorrect={false} autoComplete="off" placeholder="CJ12ABC" onSubmitEditing={() => void add()} />
      <Text style={[styles.hint, { color: colors.textMuted }]}>{t.plateHint}</Text>
      {error ? <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      <View style={styles.actions}>
        <AppButton label={t.add} icon="person-add-outline" loading={busy} disabled={!length || !plate.trim() || busy} onPress={() => void add()} />
        {onCancel ? <AppButton label={t.cancel} variant="ghost" disabled={busy} onPress={onCancel} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  error: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  hint: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small, marginTop: -spacing.xs },
});
