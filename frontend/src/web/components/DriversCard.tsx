/**
 * web/components/DriversCard.tsx
 *
 * What: Settings' "Drivers" card: the list (with whether each driver has a CNP), edit a driver in place
 *       (name, a new CNP, or remove the CNP), delete one with their CNP (asks first; the server refuses
 *       while the driver is on an open shipment), and add a new one. The server never sends a CNP back.
 * Why:  the backend starts with no drivers; the office keeps the list right. `onNotice` shows the
 *       result at the bottom of the screen ("Kovács István added").
 */
import React, { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Card } from "../../components/Card";
import { Banner } from "../../components/StateViews";
import { errorMessage } from "../../services/apiClient";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import { focusRing } from "../../components/focusRing";
import type { Driver } from "../../types";
import { useWebStrings } from "../i18n/useWebStrings";
import { deleteDriver, listDrivers, updateDriver } from "../services/shipments";
import { AddDriverForm } from "./AddDriverForm";
import { RemovePageButton } from "./RemovePageButton";

export function DriversCard({ onNotice }: { onNotice: (message: string) => void }) {
  const { colors } = useTheme();
  const t = useWebStrings().drivers;
  const [drivers, setDrivers] = useState<Driver[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // driver id being edited
  const [open, setOpen] = useState(false); // the list drops down from its button; adding stays below

  const load = () => listDrivers().then((d) => { setDrivers(d); setLoadError(null); }).catch((caught) => setLoadError(errorMessage(caught)));
  useEffect(() => { void load(); }, []);

  return (
    <Card title={t.title}>
      {loadError ? <Banner tone="danger" message={t.couldNotLoad(loadError)} /> : null}
      {drivers && drivers.length === 0 ? <Text style={[styles.text, { color: colors.textMuted }]}>{t.none}</Text> : null}
      {drivers && drivers.length > 0 ? (
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={t.list(drivers.length)}
          style={(state) => [styles.toggle, { borderColor: colors.border, backgroundColor: colors.surface }, focusRing(state, colors.text)]}>
          <Text style={[styles.name, { color: colors.text }]}>{t.list(drivers.length)}</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={iconSize.sm} color={colors.text} />
        </Pressable>
      ) : null}
      {open && drivers?.map((d) =>
        editing === d.id ? (
          <EditRow key={d.id} driver={d} onCancel={() => setEditing(null)} onSaved={(message) => { setEditing(null); onNotice(message); void load(); }} />
        ) : (
          <View key={d.id} style={[styles.row, { borderColor: colors.border }]}>
            <Text style={[styles.name, { color: colors.text }]}>{d.name}</Text>
            <Text style={[styles.text, { color: d.hasCnp ? colors.textMuted : colors.danger }]}>{d.hasCnp ? t.hasCnp : t.noCnp}</Text>
            <View style={styles.actions}>
              <AppButton label={t.edit} icon="create-outline" variant="ghost" onPress={() => setEditing(d.id)} accessibilityHint={d.name} />
              <RemovePageButton key={d.id} label={t.delete} confirmText={t.deleteConfirm(d.name)} confirmLabel={t.delete} errorTitle={t.couldNotDelete}
                onRemove={async () => { await deleteDriver(d.id); onNotice(t.deleted(d.name)); await load(); }} />
            </View>
          </View>
        ),
      )}
      <AddDriverForm onAdded={(d) => { onNotice(t.added(d.name)); void load(); }} />
    </Card>
  );
}

function EditRow({ driver, onSaved, onCancel }: { driver: Driver; onSaved: (message: string) => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings().drivers;
  const [name, setName] = useState(driver.name);
  const [cnp, setCnp] = useState(""); // empty = keep the current CNP (the server never sends it back)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = name.trim().length;

  const save = async () => {
    if (busy) return;
    if (length < 2 || length > 80) return setError(t.nameLength);
    if (cnp && !/^\d{13}$/.test(cnp)) return setError(t.cnpDigits);
    setBusy(true);
    setError(null);
    try {
      const saved = await updateDriver(driver.id, { name, ...(cnp ? { cnp } : {}) });
      setCnp("");
      onSaved(t.renamed(saved.name));
    } catch (caught) {
      setError(`${t.couldNotSave}: ${errorMessage(caught)}`);
      setBusy(false);
    }
  };

  return (
    <View style={styles.gap}>
      <AppTextField label={t.name} value={name} onChangeText={(v) => { setName(v); setError(null); }} maxLength={80} autoFocus onSubmitEditing={() => void save()} />
      <AppTextField label={driver.hasCnp ? t.cnpNew : t.cnp} value={cnp} onChangeText={(v) => { setCnp(v.replace(/\D/g, "")); setError(null); }} maxLength={13}
        keyboardType="number-pad" inputMode="numeric" autoComplete="off" onSubmitEditing={() => void save()} />
      {error ? <Text style={[styles.text, { color: colors.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      <View style={styles.actions}>
        <AppButton label={t.saveName} icon="save-outline" loading={busy} disabled={!length || busy} onPress={() => void save()} />
        <AppButton label={t.cancel} variant="ghost" disabled={busy} onPress={onCancel} />
        {driver.hasCnp ? (
          <RemovePageButton label={t.removeCnp} confirmText={t.removeCnpConfirm(driver.name)} confirmLabel={t.removeCnp} errorTitle={t.couldNotRemoveCnp} disabled={busy}
            onRemove={async () => { await updateDriver(driver.id, { cnp: null }); onSaved(t.cnpRemoved(driver.name)); }} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md },
  row: { gap: spacing.xs, paddingBottom: spacing.sm, borderBottomWidth: 1 },
  name: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  text: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: spacing.sm },
  gap: { gap: spacing.sm },
});
