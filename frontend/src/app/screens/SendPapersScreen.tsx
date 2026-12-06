/**
 * app/screens/SendPapersScreen.tsx
 *
 * What: "Send papers" at loading: the truck plate (prefilled: the office's plate for this driver, else the
 *       last trip's) and the papers, in
 *       the same order and with the same choices as the office's Capture: invoice, CMR, aviz, each
 *       with as many pages as needed, each page a photo (camera or gallery) or a PDF.
 *       Sending starts a draft for the office (POST /drivers/:id/shipments) and uploads each page;
 *       the trip then waits in My trips until the UIT arrives.
 *       With a `tripId` it only adds pages to that trip (a CMR / aviz from the road).
 *       The transport e-mail stays an office input: the driver does not get it.
 * Why:  the papers only exist in the truck; this replaces photographing them into a chat.
 */
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useLayoutEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Card } from "../../components/Card";
import { focusRing } from "../../components/focusRing";
import { Banner } from "../../components/StateViews";
import type { SendPapersProps } from "../../navigation/types";
import { ApiError, errorMessage } from "../../services/apiClient";
import { useCurrentDriver } from "../services/DriverContext";
import { sendTripPage, startPapers } from "../services/driver";
import { PdfTooLargeError, pickPdf } from "../services/pickPdf";
import { ImageTooLargeError, pickImageBase64, type PickedImage } from "../../services/imagePicker";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { DocumentKind } from "../../types";
import { DRIVER_MAX_WIDTH } from "./MyTripsScreen";
import { isPlate, normalisePlate } from "./tripState";
import { useStrings } from "../../i18n/LanguageContext";

/** The office's Capture order. */
const SLOTS: { kind: DocumentKind }[] = [{ kind: "invoice" }, { kind: "cmr" }, { kind: "aviz" }];

/** Enough for a long invoice; keeps one send under a few minutes on a mobile connection. */
const MAX_PAGES = 6;

/** Same limit as services/imagePicker.ts, below the backend's 6 MB photo body limit. */
const MAX_BASE64_CHARS = 5_500_000;

/** One page waiting to go: a photo (with a preview) or a PDF (with its file name). */
type Page = { id: number; kind: DocumentKind; base64: string } & ({ type: "photo"; uri: string } | { type: "pdf"; name: string });

/** The camera, for the papers in the cab. Returns null when cancelled or the permission is refused. */
async function takePhoto(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return null;
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], base64: true, quality: 0.5, exif: false });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset?.base64) return null;
  if (asset.base64.length > MAX_BASE64_CHARS) throw new ImageTooLargeError();
  return { base64: asset.base64, uri: asset.uri };
}

export function SendPapersScreen({ route, navigation }: SendPapersProps) {
  const { colors } = useTheme();
  const t = useStrings();
  // Android draws under the button bar: keep the last item (e.g. "Add CMR / aviz photo") above it.
  const { bottom } = useSafeAreaInsets();
  const driver = useCurrentDriver();
  const [plate, setPlate] = useState(route.params.plate ?? "");
  const [pages, setPages] = useState<Page[]>([]);
  const nextId = useRef(1);
  // Kept across a failed send, so "Try again" resumes: the draft once, each page once.
  const existingTrip = route.params.tripId ?? null;
  const slots = existingTrip && !route.params.withInvoice ? SLOTS.filter((s) => s.kind !== "invoice") : SLOTS;
  const [tripId, setTripId] = useState<string | null>(existingTrip);
  const [sent, setSent] = useState<number[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A page the server refused (422 PHOTO_UNREADABLE: a blurry photo, a scan PDF): the driver adds it again.
  const [unreadable, setUnreadable] = useState<Partial<Record<DocumentKind, "photo" | "pdf">>>({});
  const [avizOpen, setAvizOpen] = useState(false); // the optional aviz, opened from its link

  const cleanPlate = normalisePlate(plate);
  const plateOk = existingTrip !== null || isPlate(plate);
  const toSend = pages.filter((p) => !sent.includes(p.id));

  useLayoutEffect(() => {
    if (existingTrip) navigation.setOptions({ title: t.papers.addTitle });
  }, [navigation, existingTrip, t]);

  const add = async (kind: DocumentKind, source: "camera" | "gallery" | "pdf"): Promise<void> => {
    setError(null);
    try {
      let page: Page | null = null;
      if (source === "pdf") {
        const pdf = await pickPdf();
        if (pdf) page = { id: nextId.current++, kind, type: "pdf", base64: pdf.base64, name: pdf.name };
      } else {
        const photo = await (source === "camera" ? takePhoto() : pickImageBase64());
        if (photo) page = { id: nextId.current++, kind, type: "photo", base64: photo.base64, uri: photo.uri };
      }
      if (page) {
        const added = page;
        setPages((all) => [...all, added]);
        setUnreadable((all) => ({ ...all, [kind]: undefined }));
      }
    } catch (caught) {
      setError(caught instanceof ImageTooLargeError || caught instanceof PdfTooLargeError ? caught.message : errorMessage(caught));
    }
  };

  const remove = (id: number) => setPages((all) => all.filter((p) => p.id !== id));

  const send = async (): Promise<void> => {
    setSending(true);
    setError(null);
    try {
      const id = tripId ?? (await startPapers(driver.id, cleanPlate)).id;
      setTripId(id);
      const done = [...sent];
      // Paper by paper, in the office's order, each paper's pages in the order they were added.
      for (const { kind } of slots) {
        for (const page of pages.filter((p) => p.kind === kind && !done.includes(p.id))) {
          try {
            await sendTripPage(driver.id, id, kind, page.type === "pdf" ? { pdfBase64: page.base64 } : { imageBase64: page.base64 });
          } catch (caught) {
            if (!(caught instanceof ApiError && caught.code === "PHOTO_UNREADABLE")) throw caught;
            // The server decides what an unreadable page is; the driver only sees which one to add again.
            remove(page.id);
            setUnreadable((all) => ({ ...all, [kind]: page.type }));
            return;
          }
          done.push(page.id);
          setSent([...done]);
        }
      }
      navigation.goBack(); // back to the trip or My trips, which show the new photo count
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={[styles.page, { paddingBottom: spacing.lg + bottom }]} keyboardShouldPersistTaps="handled">
      <Text style={[styles.hint, { color: colors.textMuted }]}>{existingTrip ? t.papers.hintExisting : t.papers.hintNew}</Text>

      {existingTrip ? null : (
        <AppTextField
          label={t.papers.plate}
          value={plate}
          onChangeText={setPlate}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={30}
          editable={!tripId && !sending}
          placeholder="CJ12ABC"
        />
      )}
      {!existingTrip && plate !== "" && !plateOk ? <Text style={[styles.fieldError, { color: colors.danger }]}>{t.papers.plateError}</Text> : null}

      {slots.map(({ kind }) => {
        const label = t.papers.slot[kind];
        const mine = pages.filter((p) => p.kind === kind);
        const full = mine.length >= MAX_PAGES;
        const refused = unreadable[kind];
        const newest = mine.at(-1);
        // Like the office's Capture: the optional aviz opens from a link (a road trip's CMR / aviz shows both).
        if (kind === "aviz" && !existingTrip && mine.length === 0 && !avizOpen && !refused) {
          return (
            <Pressable key={kind} onPress={() => setAvizOpen(true)} accessibilityRole="button" style={(state) => [styles.addLink, focusRing(state, colors.text)]}>
              <Ionicons name="add" size={iconSize.sm} color={colors.text} />
              <Text style={[styles.addLinkText, { color: colors.text }]}>{t.papers.addAviz}</Text>
            </Pressable>
          );
        }
        return (
          <Card key={kind}>
            <View style={styles.slotHead}>
              <View style={[styles.preview, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}>
                {newest?.type === "photo" ? (
                  <Image source={{ uri: newest.uri }} style={styles.previewImage} resizeMode="cover" accessibilityLabel={t.papers.pageOf(label, mine.length)} />
                ) : newest?.type === "pdf" ? (
                  <View style={styles.pdfThumb} accessibilityRole="text" accessibilityLabel={`${label}: PDF`}>
                    <Ionicons name="document-text" size={iconSize.lg} color={colors.text} />
                    <Text style={[styles.pdfTag, { color: colors.text }]}>PDF</Text>
                  </View>
                ) : (
                  <Ionicons name="document-outline" size={iconSize.lg} color={colors.textMuted} />
                )}
              </View>
              <View style={styles.flex}>
                <Text style={[styles.slotLabel, { color: colors.text }]}>{label}</Text>
                <Text style={[styles.slotState, { color: colors.textMuted }]}>{mine.length ? t.papers.pages(mine.length) : t.papers.notAdded}</Text>
              </View>
            </View>
            {refused ? (
              <Text style={[styles.fieldError, styles.noLift, { color: colors.danger }]} accessibilityLiveRegion="polite">
                {refused === "pdf" ? t.papers.unreadablePdf : t.papers.unreadable}
              </Text>
            ) : null}
            {mine.map((page, i) => {
              const isSent = sent.includes(page.id);
              return (
                <View key={page.id} style={styles.slotRow}>
                  {page.type === "photo" ? (
                    <Image source={{ uri: page.uri }} style={[styles.thumb, { borderColor: colors.border }]} accessibilityLabel={t.papers.pageOf(label, i + 1)} />
                  ) : (
                    <View style={[styles.thumb, styles.pdfThumb, { borderColor: colors.border, backgroundColor: colors.background }]} accessibilityLabel={t.papers.pageOf(label, i + 1)}>
                      <Ionicons name="document-text-outline" size={iconSize.md} color={colors.danger} />
                      <Text style={[styles.pdfTag, { color: colors.danger }]}>PDF</Text>
                    </View>
                  )}
                  <View style={styles.flex}>
                    <Text style={[styles.pageName, { color: colors.text }]} numberOfLines={1}>
                      {page.type === "pdf" ? page.name : t.papers.page(i + 1)}
                    </Text>
                    <Text style={[styles.slotState, { color: isSent ? colors.success : colors.textMuted }]}>{isSent ? t.papers.sent : t.papers.ready}</Text>
                  </View>
                  {!isSent ? <AppButton label={t.papers.remove} icon="trash-outline" variant="ghost" disabled={sending} onPress={() => remove(page.id)} /> : null}
                </View>
              );
            })}
            {full ? null : (
              <View style={styles.actions}>
                <AppButton label={mine.length === 0 ? t.papers.takePhoto : t.papers.addPage} icon="camera" variant="secondary" disabled={sending} onPress={() => void add(kind, "camera")} />
                <AppButton label={t.papers.choose} icon="images-outline" variant="ghost" disabled={sending} onPress={() => void add(kind, "gallery")} />
                <AppButton label={t.papers.pdf} icon="document-attach-outline" variant="ghost" disabled={sending} onPress={() => void add(kind, "pdf")} />
              </View>
            )}
          </Card>
        );
      })}

      {error ? <Banner tone="danger" title={t.papers.notSent} message={error} /> : null}

      <AppButton
        label={error ? t.common.tryAgain : toSend.length > 1 ? t.papers.sendN(toSend.length) : existingTrip ? t.papers.sendPhoto : t.papers.title}
        icon="paper-plane"
        loading={sending}
        disabled={!plateOk || toSend.length === 0}
        accessibilityHint={t.papers.sendHint}
        onPress={() => void send()}
        size="large"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.md, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center", flexGrow: 1 },
  hint: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  fieldError: { fontFamily: fontFamily.medium, fontSize: fontSize.small, lineHeight: lineHeight.small, marginTop: -spacing.sm },
  // The office's Capture slot: preview on the left, name and page count beside it.
  slotHead: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  preview: { width: 56, height: 72, borderRadius: radius.sm, borderWidth: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  previewImage: { width: "100%", height: "100%" },
  slotLabel: { fontFamily: fontFamily.semibold, fontSize: fontSize.title, lineHeight: lineHeight.title },
  slotRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  slotState: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  addLink: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start" },
  addLinkText: { fontFamily: fontFamily.medium, fontSize: fontSize.body, textDecorationLine: "underline" },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, borderWidth: 1 },
  pdfThumb: { alignItems: "center", justifyContent: "center", gap: spacing.xs },
  pdfTag: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.small - 2 },
  pageName: { fontFamily: fontFamily.medium, fontSize: fontSize.body },
  flex: { flex: 1 },
  noLift: { marginTop: 0 },
});
