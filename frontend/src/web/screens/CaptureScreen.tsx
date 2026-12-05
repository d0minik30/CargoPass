/**
 * web/screens/CaptureScreen.tsx
 *
 * What: the operator adds the invoice (Factură), the CMR and optionally the delivery note (Aviz),
 *       then reads them. One "Add photo or PDF" button per paper; "Who sent it?" is folded to one
 *       line; the optional delivery note opens from a link.
 * Why:  the documents are the only input; everything else on the shipment is read from them.
 */
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import React, { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { RemovePageButton } from "../components/RemovePageButton";
import { canRemovePages } from "../logic/pages";
import { SourcePicker } from "../components/SourcePicker";
import { TransportEmailBox } from "../components/TransportEmailBox";
import { PaperLabel } from "../components/PaperLabel";
import { Screen } from "../../components/Screen";
import { Banner, LoadingView } from "../../components/StateViews";
import type { OperatorStackParamList } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { addDocument, fetchDocument, getShipment, readDocuments, releasePapers, removeDocument, type LoadedPaper, type PaperFile } from "../services/shipments";
import { pickPaperFile } from "../services/pickFile";
import { focusRing } from "../../components/focusRing";
import { useWebStrings } from "../i18n/useWebStrings";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { Shipment } from "../../types";

type Props = NativeStackScreenProps<OperatorStackParamList, "Capture">;
type Kind = "invoice" | "cmr" | "aviz";
type Source = "office" | "buyer" | "supplier" | "carrier";

const SLOTS: { kind: Kind }[] = [{ kind: "invoice" }, { kind: "cmr" }, { kind: "aviz" }];

// shortcut: dev-only way to see the error state on web without a code change: open the app with ?failRead=1.
const failRead = Platform.OS === "web" && typeof window !== "undefined" && window.location.search.includes("failRead=1");

export function CaptureScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const { shipmentId } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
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

  useEffect(() => {
    getShipment(shipmentId).then(setShipment).catch((caught) => setAddError(errorMessage(caught)));
  }, [shipmentId]);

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
      if (file) setShipment(await addDocument(shipmentId, kind, file, sources[kind] ?? "office"));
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
      await readDocuments(shipmentId, { failOnce: failRead });
      navigation.replace("Review", { shipmentId });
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
                          setShipment(await removeDocument(shipmentId, newest.id));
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

        {shipment ? <TransportEmailBox shipment={shipment} onSaved={setShipment} onDirty={setEmailDirty} /> : null}

        {addError ? <Banner tone="danger" title={t.capture.couldNotAdd} message={addError} /> : null}
        {readError ? (
          <View style={styles.gap}>
            <Banner tone="danger" title={t.capture.couldNotRead} message={readError} />
            <AppButton label={t.common.tryAgain} icon="refresh" variant="secondary" onPress={() => void read()} style={styles.alignStart} />
          </View>
        ) : null}

        {emailDirty ? <Text style={[styles.hint, { color: colors.textMuted }]}>{t.capture.finishEmail}</Text> : null}
        <AppButton label={t.capture.read} icon="scan-outline" disabled={!hasDocument || !!busyKind || emailDirty} onPress={() => void read()} style={styles.alignStart} accessibilityHint={emailDirty ? t.capture.finishEmailHint : hasDocument ? undefined : t.capture.addDocFirst} />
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
});
