/**
 * web/screens/CaptureScreen.tsx
 *
 * What: the operator adds the invoice (Factură), the CMR and optionally the delivery note (Aviz),
 *       then reads them. One "Add photo or PDF" button per paper; "Who sent it?" is folded to one
 *       line; the optional delivery note opens from a link. The driver is picked here too (or added).
 * Why:  the documents are the only input; everything else on the shipment is read from them.
 */
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import React, { useEffect, useRef, useState } from "react";
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { RemovePageButton } from "../components/RemovePageButton";
import { canRemovePages } from "../logic/pages";
import { SourcePicker } from "../components/SourcePicker";
import { AddDriverForm } from "../components/AddDriverForm";
import { DriverCodeBox } from "../components/DriverCodeBox";
import { FieldRow } from "../components/FieldRow";
import { TransportEmailBox } from "../components/TransportEmailBox";
import { PaperLabel } from "../components/PaperLabel";
import { Screen } from "../../components/Screen";
import { Banner, LoadingView } from "../../components/StateViews";
import type { OperatorStackParamList } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { addDocument, createShipment, deleteShipment, fetchDocument, getShipment, listDrivers, readDocuments, releasePapers, removeDocument, updateShipment, type LoadedPaper, type PaperFile } from "../services/shipments";
import { pickPaperFile } from "../services/pickFile";
import { focusRing } from "../../components/focusRing";
import { useWebStrings } from "../i18n/useWebStrings";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { Driver, DriverWithCode, Shipment } from "../../types";

type Props = NativeStackScreenProps<OperatorStackParamList, "Capture">;
type Kind = "invoice" | "cmr" | "aviz";
type Source = "office" | "buyer" | "supplier" | "carrier";

const SLOTS: { kind: Kind }[] = [{ kind: "invoice" }, { kind: "cmr" }, { kind: "aviz" }];

// shortcut: dev-only way to see the error state on web without a code change: open the app with ?failRead=1.
const failRead = Platform.OS === "web" && typeof window !== "undefined" && window.location.search.includes("failRead=1");

export function CaptureScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const { fresh } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
  // A new shipment exists on the server only from its first save (a paper chosen, the e-mail saved):
  // "New shipment" and leaving without adding anything store nothing.
  const creating = useRef<Promise<Shipment> | null>(null);
  const ensureShipment = async (): Promise<Shipment> => {
    if (latest.current) return latest.current;
    creating.current ??= createShipment().then((s) => {
      setShipment(s);
      navigation.setParams({ shipmentId: s.id }); // a refresh or Back then knows the saved draft
      return s;
    });
    return creating.current;
  };
  // A new shipment is kept only when the operator saves it or reads it; leaving otherwise discards it.
  const kept = useRef(!fresh);
  const latest = useRef<Shipment | null>(null);
  latest.current = shipment;
  const [leaving, setLeaving] = useState<Parameters<typeof navigation.dispatch>[0] | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [discardError, setDiscardError] = useState<string | null>(null);

  useEffect(() => navigation.addListener("beforeRemove", (e) => {
    if (kept.current) return;
    const s = latest.current;
    if (!s) return; // nothing was saved: nothing to discard
    if (s.documents.length === 0 && !s.transportRequest) {
      // Saved, then emptied again: discard quietly. shortcut: a failed delete leaves an empty draft (Delete draft in Running removes it).
      void deleteShipment(s.id).catch(() => undefined);
      return;
    }
    e.preventDefault();
    setLeaving(e.data.action);
  }), [navigation]);

  const leave = (action: Parameters<typeof navigation.dispatch>[0]) => {
    kept.current = true;
    setLeaving(null);
    navigation.dispatch(action);
  };
  const discard = async () => {
    if (!leaving || discarding) return;
    setDiscarding(true);
    setDiscardError(null);
    try {
      if (latest.current) await deleteShipment(latest.current.id);
      leave(leaving);
    } catch (caught) {
      setDiscardError(errorMessage(caught));
    } finally {
      setDiscarding(false);
    }
  };
  const [busyKind, setBusyKind] = useState<Kind | null>(null);
  const [reading, setReading] = useState(false);
  // Pasted e-mail text not saved yet: Read documents waits for it, so the text is not lost on the way to Review.
  const [emailDirty, setEmailDirty] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [removedKind, setRemovedKind] = useState<Kind | null>(null); // paper where a page was removed: say so there, until the next add
  const [thumbs, setThumbs] = useState<Record<string, LoadedPaper>>({});
  const [sources, setSources] = useState<Partial<Record<Kind, Source>>>({}); // who sent the slot's next upload
  const [avizOpen, setAvizOpen] = useState(false); // the optional delivery note, opened from its link
  const requested = useRef(new Set<string>());
  const [drivers, setDrivers] = useState<Driver[] | null>(null); // null: still loading
  const [driversError, setDriversError] = useState<string | null>(null);
  const [driverError, setDriverError] = useState<string | null>(null);
  const [addingDriver, setAddingDriver] = useState(false);
  const [newDriverCode, setNewDriverCode] = useState<DriverWithCode | null>(null); // shown once, until Done
  useEffect(() => {
    listDrivers().then(setDrivers).catch((caught) => setDriversError(errorMessage(caught)));
  }, []);
  // Reading the papers keeps the driver, so picking one here saves a step in Review.
  // The pick is also remembered here: Read sends it again if the saved shipment lost it.
  const chosenDriver = useRef<string | null>(null);
  const pickDriver = async (driverId: string) => {
    chosenDriver.current = driverId;
    setDriverError(null);
    try {
      setShipment(await updateShipment((await ensureShipment()).id, { driverId }));
    } catch (caught) {
      setDriverError(errorMessage(caught));
    }
  };

  // An existing draft is loaded once; a new one starts empty (created at its first save).
  const openedId = useRef(route.params.shipmentId);
  useEffect(() => {
    if (openedId.current) getShipment(openedId.current).then(setShipment).catch((caught) => setAddError(errorMessage(caught)));
  }, []);

  // Stored photos need the login header, so they are fetched once and shown as data URLs.
  useEffect(() => {
    for (const { uri } of shipment?.documents ?? []) {
      if (!uri || requested.current.has(uri)) continue;
      requested.current.add(uri);
      fetchDocument(uri).then((paper) => setThumbs((t) => ({ ...t, [uri]: paper }))).catch(() => undefined); // no preview: the slot still says "Added"
    }
  }, [shipment]);

  // Free the PDF previews' memory when Capture closes.
  const shownThumbs = useRef(thumbs);
  shownThumbs.current = thumbs;
  useEffect(() => () => releasePapers(Object.values(shownThumbs.current)), []);

  // Adding to a filled slot appends another page; the slot shows the newest one.
  const pagesOf = (kind: Kind) => shipment?.documents.filter((d) => d.kind === kind) ?? [];
  const newestOf = (kind: Kind) => pagesOf(kind).pop();
  const uriOf = (kind: Kind) => newestOf(kind)?.uri;
  // Read documents works with papers, or with only the transport e-mail.
  const hasDocument = (shipment?.documents.length ?? 0) > 0 || !!shipment?.transportRequest;

  const add = async (kind: Kind) => {
    if (busyKind) return;
    setBusyKind(kind);
    setAddError(null);
    setRemovedKind(null);
    try {
      const file: PaperFile | null = await pickPaperFile();
      if (file) setShipment(await addDocument((await ensureShipment()).id, kind, file, sources[kind] ?? "office"));
    } catch (caught) {
      setAddError(errorMessage(caught));
    } finally {
      setBusyKind(null);
    }
  };

  const read = async () => {
    if (reading) return;
    setReading(true);
    setReadError(null);
    try {
      if (!shipment) return; // Read is only enabled once something is saved
      // The driver picked here reaches Review even if a save raced it (a late answer can carry no driver).
      if (chosenDriver.current && shipment.driverId !== chosenDriver.current) {
        await updateShipment(shipment.id, { driverId: chosenDriver.current });
      }
      await readDocuments(shipment.id, { failOnce: failRead });
      kept.current = true; // read: no longer a throwaway draft
      navigation.replace("Review", { shipmentId: shipment.id });
    } catch (caught) {
      setReadError(errorMessage(caught));
      setReading(false);
    }
  };

  if (reading) return <LoadingView label={t.capture.reading} />;

  return (
    <Screen scroll>
      <View style={styles.page}>
        {SLOTS.map(({ kind }) => {
          const label = t.capture.slot[kind];
          const uri = uriOf(kind);
          const newest = newestOf(kind);
          const pages = pagesOf(kind).length;
          const source = sources[kind] ?? "office";
          const busy = busyKind === kind;
          if (kind === "aviz" && !pages && !avizOpen) {
            return (
              <Pressable key={kind} onPress={() => setAvizOpen(true)} accessibilityRole="button" style={(state) => [styles.addLink, focusRing(state, colors.text)]}>
                <Ionicons name="add" size={iconSize.sm} color={colors.text} />
                <Text style={[styles.addLinkText, { color: colors.text }]}>{t.capture.addAviz}</Text>
              </Pressable>
            );
          }
          return (
            <Card key={kind}>
              <View style={styles.slot}>
                <View style={[styles.thumb, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
                  {uri && thumbs[uri]?.type === "image" ? <Image source={{ uri: thumbs[uri].dataUrl }} style={styles.image} resizeMode="cover" accessibilityLabel={t.capture.added(label)} />
                    : uri && thumbs[uri]?.type === "pdf" ? (
                      <View style={styles.pdfTile} accessibilityRole="text" accessibilityLabel={`${label}: PDF`}>
                        <Ionicons name="document-text" size={iconSize.lg} color={colors.text} />
                        <Text style={[styles.label, { color: colors.text }]}>PDF</Text>
                      </View>
                    ) : <Ionicons name="document-outline" size={iconSize.lg} color={colors.textMuted} />}
                </View>
                <View style={styles.slotMain}>
                  <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
                  <Text style={[styles.hint, { color: colors.textMuted }]}>{pages ? t.capture.pages(pages) : t.capture.notAdded}</Text>
                  {newest ? <PaperLabel document={newest} /> : null}
                  <SourcePicker value={source} onChange={(v) => setSources((all) => ({ ...all, [kind]: v }))} about={label} />
                  <View style={styles.actions}>
                    <AppButton label={uri ? t.capture.addPage : t.capture.addFile} icon="add" variant="secondary" loading={busy} disabled={!!busyKind && !busy} onPress={() => void add(kind)} />
                  </View>
                  {newest && shipment && canRemovePages(shipment.status) ? (
                    <RemovePageButton
                      key={newest.id}
                      label={t.pages.removeLastPage}
                      disabled={!!busyKind}
                      onRemove={async () => {
                        setBusyKind(kind); // blocks Add and Read while the page is removed
                        try {
                          setShipment(await removeDocument(shipment.id, newest.id));
                          setRemovedKind(kind);
                        } finally {
                          setBusyKind(null);
                        }
                      }}
                    />
                  ) : null}
                  {removedKind === kind ? <Banner tone="info" message={t.pages.removed} /> : null}
                </View>
              </View>
            </Card>
          );
        })}

        <Card>
          <View style={styles.gap}>
            <FieldRow label={t.review.driver} value={shipment?.driverId ?? chosenDriver.current ?? ""} options={(drivers ?? []).map((d) => ({ value: d.id, label: d.name }))} onChange={(id) => void pickDriver(id)} />
            {driversError ? <Banner tone="danger" message={t.review.driversError(driversError)} />
              : drivers === null ? <Text style={[styles.hint, { color: colors.textMuted }]}>{t.review.loadingDrivers}</Text>
              : drivers.length === 0 && !addingDriver ? <Text style={[styles.hint, { color: colors.textMuted }]}>{t.drivers.none}</Text> : null}
            {driverError ? <Banner tone="danger" message={driverError} /> : null}
            {addingDriver ? (
              <AddDriverForm onCancel={() => setAddingDriver(false)} onAdded={(d) => {
                setAddingDriver(false);
                setNewDriverCode(d);
                setDrivers((all) => [...(all ?? []), d]);
                void pickDriver(d.id);
              }} />
            ) : (
              <AppButton label={t.drivers.add} icon="person-add-outline" variant="ghost" onPress={() => setAddingDriver(true)} style={styles.alignStart} />
            )}
            {newDriverCode ? <DriverCodeBox name={newDriverCode.name} code={newDriverCode.code} onDone={() => setNewDriverCode(null)} /> : null}
          </View>
        </Card>

        {shipment || !openedId.current ? <TransportEmailBox shipment={shipment} ensureShipment={ensureShipment} onSaved={setShipment} onDirty={setEmailDirty} /> : null}

        {addError ? <Banner tone="danger" title={t.capture.couldNotAdd} message={addError} /> : null}
        {readError ? (
          <View style={styles.gap}>
            <Banner tone="danger" title={t.capture.couldNotRead} message={readError} />
            <AppButton label={t.common.tryAgain} icon="refresh" variant="secondary" onPress={() => void read()} style={styles.alignStart} />
          </View>
        ) : null}

        {emailDirty ? <Text style={[styles.hint, { color: colors.textMuted }]}>{t.capture.finishEmail}</Text> : null}
        <View style={styles.actions}>
          <AppButton label={t.capture.read} icon="scan-outline" disabled={!hasDocument || !!busyKind || emailDirty} onPress={() => void read()} accessibilityHint={emailDirty ? t.capture.finishEmailHint : hasDocument ? undefined : t.capture.addDocFirst} />
          {fresh ? <AppButton label={t.capture.saveDraft} icon="save-outline" variant="secondary" disabled={!!busyKind || !hasDocument} onPress={() => { kept.current = true; navigation.goBack(); }} /> : null}
        </View>
        <Modal visible={leaving !== null} transparent animationType="fade" onRequestClose={() => setLeaving(null)}>
          <View style={styles.scrim}>
            <View style={[StyleSheet.absoluteFill, styles.dim, { backgroundColor: colors.text }]} />
            <Card title={t.capture.discardTitle} style={styles.dialog}>
              <Text style={[styles.hint, { color: colors.text }]}>{t.capture.discardText}</Text>
              <View style={styles.actions}>
                <AppButton label={t.capture.discard} icon="trash-outline" variant="danger" loading={discarding} disabled={discarding} onPress={() => void discard()} />
                <AppButton label={t.capture.saveDraft} icon="save-outline" variant="secondary" disabled={discarding} onPress={() => leaving && leave(leaving)} />
                <AppButton label={t.capture.keepEditing} variant="ghost" disabled={discarding} onPress={() => { setLeaving(null); setDiscardError(null); }} />
              </View>
              {discardError ? <Banner tone="danger" title={t.capture.couldNotDiscard} message={discardError} /> : null}
            </Card>
          </View>
        </Modal>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 720, alignSelf: "center", gap: spacing.lg },
  slot: { flexDirection: "row", gap: spacing.lg },
  thumb: { width: 56, height: 72, borderRadius: radius.sm, borderWidth: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  image: { width: "100%", height: "100%" },
  pdfTile: { alignItems: "center", gap: spacing.xs },
  slotMain: { flex: 1, gap: spacing.sm },
  label: { fontFamily: fontFamily.semibold, fontSize: fontSize.title, lineHeight: lineHeight.title },
  addLink: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start" },
  addLinkText: { fontFamily: fontFamily.medium, fontSize: fontSize.body, textDecorationLine: "underline" },
  hint: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  gap: { gap: spacing.md },
  alignStart: { alignSelf: "flex-start" },
  scrim: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg },
  dim: { opacity: 0.4 },
  dialog: { width: "100%", maxWidth: 480 },
});
