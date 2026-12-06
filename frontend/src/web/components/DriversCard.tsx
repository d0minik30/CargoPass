/**
 * web/components/DriversCard.tsx
 *
 * What: Settings' "Drivers" card: the list, edit a driver's name and truck plate in place, delete one (asks first; the
 *       server refuses while the driver is on an open shipment), give a new login code (the old
 *       phone is logged out), and add a new one. A new code is shown once, in a DriverCodeBox.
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
import type { Driver, DriverWithCode } from "../../types";
import { useWebStrings } from "../i18n/useWebStrings";
import { deleteDriver, listDrivers, renewDriverCode, updateDriver } from "../services/shipments";
import { DriverCodeBox } from "./DriverCodeBox";
import { AddDriverForm } from "./AddDriverForm";
import { RemovePageButton } from "./RemovePageButton";

export function DriversCard({ onNotice }: { onNotice: (message: string) => void }) {
  const { colors } = useTheme();
  const t = useWebStrings().drivers;
  const [drivers, setDrivers] = useState<Driver[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // driver id being edited
  const [open, setOpen] = useState(false); // the list drops down from its button; adding stays below
  const [shownCode, setShownCode] = useState<DriverWithCode | null>(null); // shown once, until Done
  const [codeError, setCodeError] = useState<string | null>(null);

  const renew = async (d: Driver) => {
    setCodeError(null);
    try {
      setShownCode(await renewDriverCode(d.id));
      await load();
    } catch (caught) {
      setCodeError(`${t.couldNotRenew}: ${errorMessage(caught)}`);
    }
  };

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
          <RenameRow key={d.id} driver={d} onCancel={() => setEditing(null)} onSaved={(saved) => { setEditing(null); onNotice(t.renamed(saved.name)); void load(); }} />
        ) : (
          <View key={d.id} style={[styles.row, { borderColor: colors.border }]}>
            <Text style={[styles.name, { color: colors.text }]}>{d.name}</Text>
            {d.plate ? <Text style={[styles.text, { color: colors.textMuted }]}>{t.truck(d.plate)}</Text> : null}
            {d.hasCode === false ? <Text style={[styles.text, { color: colors.warning }]}>{t.noCode}</Text> : null}
            <View style={styles.actions}>
              <AppButton label={t.edit} icon="create-outline" variant="ghost" onPress={() => setEditing(d.id)} accessibilityHint={d.name} />
              <AppButton label={t.newCode} icon="key-outline" variant="ghost" onPress={() => void renew(d)} accessibilityHint={t.newCodeHint(d.name)} />
              <RemovePageButton key={d.id} label={t.delete} confirmText={t.deleteConfirm(d.name)} confirmLabel={t.delete} errorTitle={t.couldNotDelete}
                onRemove={async () => { await deleteDriver(d.id); onNotice(t.deleted(d.name)); await load(); }} />
            </View>
          </View>
        ),
      )}
      {codeError ? <Banner tone="danger" message={codeError} /> : null}
      {shownCode ? <DriverCodeBox name={shownCode.name} code={shownCode.code} onDone={() => setShownCode(null)} /> : null}
      <AddDriverForm onAdded={(d) => { onNotice(t.added(d.name)); setShownCode(d); void load(); }} />
    </Card>
  );
}

function RenameRow({ driver, onSaved, onCancel }: { driver: Driver; onSaved: (d: Driver) => void; onCancel: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings().drivers;
  const [name, setName] = useState(driver.name);
  const [plate, setPlate] = useState(driver.plate ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = name.trim().length;

  const save = async () => {
    if (busy) return;
    if (length < 2 || length > 80) return setError(t.nameLength);
    setBusy(true);
    setError(null);
    try {
      onSaved(await updateDriver(driver.id, name, plate));
    } catch (caught) {
      setError(`${t.couldNotSave}: ${errorMessage(caught)}`);
      setBusy(false);
    }
  };

  return (
    <View style={styles.gap}>
      <AppTextField label={t.name} value={name} onChangeText={(v) => { setName(v); setError(null); }} maxLength={80} autoFocus onSubmitEditing={() => void save()} />
      <AppTextField label={t.plate} value={plate} onChangeText={(v) => { setPlate(v); setError(null); }} maxLength={30} autoCapitalize="characters" autoCorrect={false} autoComplete="off" placeholder="CJ12ABC" onSubmitEditing={() => void save()} />
      {error ? <Text style={[styles.text, { color: colors.danger }]} accessibilityLiveRegion="polite">{error}</Text> : null}
      <View style={styles.actions}>
        <AppButton label={t.saveName} icon="save-outline" loading={busy} disabled={!length || busy} onPress={() => void save()} />
        <AppButton label={t.cancel} variant="ghost" disabled={busy} onPress={onCancel} />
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
