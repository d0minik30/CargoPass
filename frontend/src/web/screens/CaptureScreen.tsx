/**
 * web/screens/CaptureScreen.tsx
 *
 * What: the operator adds the invoice (Factură), the CMR and optionally the delivery note (Aviz),
 *       then reads them. Each slot is filled from the picker or from a bundled demo document.
 * Why:  the documents are the only input; everything else on the shipment is read from them.
 */
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Asset } from "expo-asset";
import React, { useEffect, useRef, useState } from "react";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { SourcePicker } from "../components/SourcePicker";
import { TransportEmailBox } from "../components/TransportEmailBox";
import { PaperLabel } from "../components/PaperLabel";
import { Screen } from "../../components/Screen";
import { Banner, LoadingView } from "../../components/StateViews";
import type { OperatorStackParamList } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { pickImageBase64 } from "../../services/imagePicker";
import { addDocument, fetchDocument, getShipment, readDocuments, releasePapers, urlToDataUrl, type LoadedPaper, type PaperFile } from "../services/shipments";
import { canPickPdf, pickPdfBase64 } from "../services/pickPdf";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { Shipment } from "../../types";

type Props = NativeStackScreenProps<OperatorStackParamList, "Capture">;
type Kind = "invoice" | "cmr" | "aviz";
type Source = "office" | "buyer" | "supplier" | "carrier";

const SLOTS: { kind: Kind; label: string; demo?: number }[] = [
  { kind: "invoice", label: "Invoice · Factură", demo: require("../../../assets/demo/invoice-fliesen-weber.png") },
  { kind: "cmr", label: "CMR", demo: require("../../../assets/demo/cmr-fliesen-weber.png") },
  { kind: "aviz", label: "Delivery note · Aviz (optional)" },
];

// shortcut: dev-only way to see the error state on web without a code change: open the app with ?failRead=1.
const failRead = Platform.OS === "web" && typeof window !== "undefined" && window.location.search.includes("failRead=1");

export function CaptureScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { shipmentId } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [busyKind, setBusyKind] = useState<Kind | null>(null);
  const [busyWhat, setBusyWhat] = useState<"photo" | "pdf" | "demo" | null>(null); // which button of the slot spins
  const [reading, setReading] = useState(false);
  // Pasted e-mail text not saved yet: Read documents waits for it, so the text is not lost on the way to Review.
  const [emailDirty, setEmailDirty] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, LoadedPaper>>({});
  const [sources, setSources] = useState<Partial<Record<Kind, Source>>>({}); // who sent the slot's next upload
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

  const add = async (kind: Kind, getFile: () => Promise<PaperFile | null>, what: "photo" | "pdf" | "demo") => {
    if (busyKind) return;
    setBusyKind(kind);
    setBusyWhat(what);
    setAddError(null);
    try {
      const file = await getFile();
      if (file) setShipment(await addDocument(shipmentId, kind, file, sources[kind] ?? "office"));
    } catch (caught) {
      setAddError(errorMessage(caught));
    } finally {
      setBusyKind(null);
      setBusyWhat(null);
    }
  };

  const pick = () => async (): Promise<PaperFile | null> => {
    const image = (await pickImageBase64())?.base64;
    return image ? { imageBase64: image } : null;
  };
  const pickPdf = () => async (): Promise<PaperFile | null> => {
    const pdf = await pickPdfBase64();
    return pdf ? { pdfBase64: pdf } : null;
  };
  const demo = (asset: number) => async (): Promise<PaperFile> => {
    const a = Asset.fromModule(asset);
    await a.downloadAsync();
    return { imageBase64: await urlToDataUrl(a.localUri ?? a.uri) };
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

  if (reading) return <LoadingView label="Reading the documents…" />;

  return (
    <Screen scroll>
      <View style={styles.page}>
        {SLOTS.map(({ kind, label, demo: asset }) => {
          const uri = uriOf(kind);
          const newest = newestOf(kind);
          const pages = pagesOf(kind).length;
          const source = sources[kind] ?? "office";
          const busy = busyKind === kind;
          return (
            <Card key={kind}>
              <View style={styles.slot}>
                <View style={[styles.thumb, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
                  {uri && thumbs[uri]?.type === "image" ? <Image source={{ uri: thumbs[uri].dataUrl }} style={styles.image} resizeMode="cover" accessibilityLabel={`${label} added`} />
                    : uri && thumbs[uri]?.type === "pdf" ? (
                      <View style={styles.pdfTile} accessibilityRole="text" accessibilityLabel={`${label}: PDF`}>
                        <Ionicons name="document-text" size={iconSize.lg} color={colors.text} />
                        <Text style={[styles.label, { color: colors.text }]}>PDF</Text>
                      </View>
                    ) : <Ionicons name="document-outline" size={iconSize.lg} color={colors.textMuted} />}
                </View>
                <View style={styles.slotMain}>
                  <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
                  <Text style={[styles.hint, { color: colors.textMuted }]}>{pages ? `${pages} ${pages === 1 ? "page" : "pages"}` : "Not added yet"}</Text>
                  {newest ? <PaperLabel document={newest} /> : null}
                  <SourcePicker value={source} onChange={(v) => setSources((all) => ({ ...all, [kind]: v }))} about={label} />
                  <View style={styles.actions}>
                    <AppButton label={uri ? "Add page" : "Add photo or file"} icon="image-outline" variant="secondary" loading={busy && busyWhat === "photo"} disabled={!!busyKind && !(busy && busyWhat === "photo")} onPress={() => void add(kind, pick(), "photo")} />
                    {canPickPdf ? <AppButton label="Add PDF" icon="document-attach-outline" variant="secondary" loading={busy && busyWhat === "pdf"} disabled={!!busyKind && !(busy && busyWhat === "pdf")} onPress={() => void add(kind, pickPdf(), "pdf")} /> : null}
                    {asset ? <AppButton label="Use demo document" icon="document-text-outline" variant="ghost" loading={busy && busyWhat === "demo"} disabled={!!busyKind && !(busy && busyWhat === "demo")} onPress={() => void add(kind, demo(asset), "demo")} /> : null}
                  </View>
                </View>
              </View>
            </Card>
          );
        })}

        {shipment ? <TransportEmailBox shipment={shipment} onSaved={setShipment} onDirty={setEmailDirty} /> : null}

        {addError ? <Banner tone="danger" title="Could not add the document" message={addError} /> : null}
        {readError ? (
          <View style={styles.gap}>
            <Banner tone="danger" title="Could not read the documents" message={readError} />
            <AppButton label="Try again" icon="refresh" variant="secondary" onPress={() => void read()} style={styles.alignStart} />
          </View>
        ) : null}

        {emailDirty ? <Text style={[styles.hint, { color: colors.textMuted }]}>Finish the e-mail first (save it, or wait for the save or remove), then read the documents.</Text> : null}
        <AppButton label="Read documents" icon="scan-outline" disabled={!hasDocument || !!busyKind || emailDirty} onPress={() => void read()} style={styles.alignStart} accessibilityHint={emailDirty ? "Finish the e-mail first" : hasDocument ? undefined : "Add at least one document first"} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 720, alignSelf: "center", gap: spacing.lg },
  slot: { flexDirection: "row", gap: spacing.lg },
  thumb: { width: 96, height: 128, borderRadius: radius.md, borderWidth: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  image: { width: "100%", height: "100%" },
  pdfTile: { alignItems: "center", gap: spacing.xs },
  slotMain: { flex: 1, gap: spacing.sm },
  label: { fontFamily: fontFamily.semibold, fontSize: fontSize.title, lineHeight: lineHeight.title },
  hint: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  gap: { gap: spacing.md },
  alignStart: { alignSelf: "flex-start" },
});
