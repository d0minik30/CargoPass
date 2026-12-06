/**
 * web/screens/DriversScreen.tsx
 *
 * What: the office's Drivers section: the list (edit a driver's name and truck plate in place, delete one
 *       (asks first; the server refuses while the driver is on an open shipment), give a new login code
 *       (the old phone is logged out)) and Add driver (POST /drivers). A new code is shown once, in a DriverCodeBox.
 * Why:  the backend starts with no drivers; the office keeps the list right. Results show at the
 *       bottom of the screen ("Kovács István added").
 */
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { Banner, LoadingView } from "../../components/StateViews";
import type { DriversProps } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, spacing } from "../../theme/tokens";
import type { Driver, DriverWithCode } from "../../types";
import { useWebStrings } from "../i18n/useWebStrings";
import { deleteDriver, listDrivers, renewDriverCode, updateDriver } from "../services/shipments";
import { AddDriverForm } from "../components/AddDriverForm";
import { DriverCodeBox } from "../components/DriverCodeBox";
import { RemovePageButton } from "../components/RemovePageButton";
import { Toast } from "../components/Toast";
import { isPlate } from "../../app/screens/tripState";

export function DriversScreen(_props: DriversProps) {
  const { colors } = useTheme();
  const all = useWebStrings();
  const t = all.drivers;
  const [drivers, setDrivers] = useState<Driver[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // driver id being edited
  const [shownCode, setShownCode] = useState<DriverWithCode | null>(null); // shown once, until Done
  const [codeError, setCodeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null); // "Kovács István added", at the bottom
  const hideNotice = useCallback(() => setNotice(null), []);

  const load = () => listDrivers().then((d) => { setDrivers(d); setLoadError(null); }).catch((caught) => setLoadError(errorMessage(caught)));
  useEffect(() => { void load(); }, []);

  const renew = async (d: Driver) => {
    setCodeError(null);
    try {
      setShownCode(await renewDriverCode(d.id));
      await load();
    } catch (caught) {
      setCodeError(`${t.couldNotRenew}: ${errorMessage(caught)}`);
    }
  };

  return (
    <View style={styles.fill}>
      <Screen scroll>
        <View style={styles.page}>
          {codeError ? <Banner tone="danger" message={codeError} /> : null}
          {shownCode ? <DriverCodeBox name={shownCode.name} code={shownCode.code} onDone={() => setShownCode(null)} /> : null}

          <Card title={drivers ? t.list(drivers.length) : t.title}>
            {loadError ? <Banner tone="danger" message={t.couldNotLoad(loadError)} /> : null}
            {drivers === null && !loadError ? <LoadingView label={all.review.loadingDrivers} /> : null}
            {drivers && drivers.length === 0 ? <Text style={[styles.text, { color: colors.textMuted }]}>{t.none}</Text> : null}
            {drivers?.map((d, i) =>
              editing === d.id ? (
                <RenameRow key={d.id} driver={d} onCancel={() => setEditing(null)} onSaved={(saved) => { setEditing(null); setNotice(t.renamed(saved.name)); void load(); }} />
              ) : (
                <View key={d.id} style={[styles.row, i < drivers.length - 1 && { borderBottomWidth: 1, borderColor: colors.border }]}>
                  <View style={styles.who}>
                    <Text style={[styles.name, { color: colors.text }]}>{d.name}</Text>
                    {d.plate ? <Text style={[styles.text, { color: colors.textMuted }]}>{t.truck(d.plate)}</Text>
                      : <Text style={[styles.text, { color: colors.warning }]}>{t.noPlate}</Text>}
                    {d.hasCode === false ? <Text style={[styles.text, { color: colors.warning }]}>{t.noCode}</Text> : null}
                  </View>
                  <View style={styles.actions}>
                    <AppButton label={t.edit} icon="create-outline" variant="ghost" onPress={() => setEditing(d.id)} accessibilityHint={d.name} />
                    <AppButton label={t.newCode} icon="key-outline" variant="ghost" onPress={() => void renew(d)} accessibilityHint={t.newCodeHint(d.name)} />
                    <RemovePageButton key={d.id} label={t.delete} confirmText={t.deleteConfirm(d.name)} confirmLabel={t.delete} errorTitle={t.couldNotDelete}
                      onRemove={async () => { await deleteDriver(d.id); setNotice(t.deleted(d.name)); await load(); }} />
                  </View>
                </View>
              ),
            )}
          </Card>

          <Card title={t.add}>
            <AddDriverForm onAdded={(d) => { setNotice(t.added(d.name)); setShownCode(d); void load(); }} />
          </Card>
        </View>
      </Screen>
      <Toast message={notice} onHide={hideNotice} />
    </View>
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
    if (!isPlate(plate)) return setError(t.plateRequired);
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
        <AppButton label={t.saveName} icon="save-outline" loading={busy} disabled={!length || !plate.trim() || busy} onPress={() => void save()} />
        <AppButton label={t.cancel} variant="ghost" disabled={busy} onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { width: "100%", maxWidth: 880, alignSelf: "center", gap: spacing.lg },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, paddingBottom: spacing.md },
  who: { gap: spacing.xs, flexShrink: 1, minWidth: 200 },
  name: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  text: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  gap: { gap: spacing.sm, paddingBottom: spacing.md },
});
