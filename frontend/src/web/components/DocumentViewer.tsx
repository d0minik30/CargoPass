/**
 * web/components/DocumentViewer.tsx
 *
 * What: the shipment's documents beside the fields: one paper type at a time (invoice, CMR,
 *       delivery note), page by page, with a 2x zoom and where each photo came from.
 * Why:  the operator checks each field against the paper without leaving the Review screen.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { fetchDocument, releasePapers, type LoadedPaper } from "../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { useWebStrings } from "../i18n/useWebStrings";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { DocumentKind, ShipmentDocument } from "../../types";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { focusRing } from "../../components/focusRing";
import { PaperLabel } from "./PaperLabel";
import { RemovePageButton } from "./RemovePageButton";

const KINDS: DocumentKind[] = ["invoice", "cmr", "aviz"];
const PAGE_RATIO = 3 / 4; // portrait A4-ish frame

export function DocumentViewer({ documents, focusId, focusNonce, onRemove }: { documents: ShipmentDocument[]; focusId?: string; focusNonce?: number; onRemove?: (documentId: string) => Promise<void> }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const kinds = KINDS.filter((k) => documents.some((d) => d.kind === k));
  const [kind, setKind] = useState<DocumentKind | null>(null);
  const [page, setPage] = useState(0);
  const [papers, setPapers] = useState<Record<string, LoadedPaper | "error">>({});
  const [zoomed, setZoomed] = useState(false);
  const [frameWidth, setFrameWidth] = useState(0);
  const requested = useRef(new Set<string>());
  const activeKind = kind && kinds.includes(kind) ? kind : kinds[0]; // invoice first, else the first paper type that has pages
  const pages = documents.filter((d) => d.kind === activeKind);
  const index = Math.max(0, Math.min(page, pages.length - 1));
  const active = pages[index];

  const chooseKind = (k: DocumentKind) => { setKind(k); setPage(0); };

  // Jump to the paper and page the caller points at: when focusId (or focusNonce, for a repeat tap)
  // changes, or when the paper first shows up in `documents`; not on every refresh of the list.
  const found = documents.some((d) => d.id === focusId);
  useEffect(() => {
    const target = documents.find((d) => d.id === focusId);
    if (!target) return;
    setKind(target.kind);
    setPage(documents.filter((d) => d.kind === target.kind).indexOf(target));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, focusNonce, found]);

  // Papers need the login header, so the shown page is fetched once: a photo as a data URL, a PDF as a blob URL.
  useEffect(() => {
    const uri = active?.uri;
    if (!uri || requested.current.has(uri)) return;
    requested.current.add(uri);
    fetchDocument(uri)
      .then((paper) => setPapers((all) => ({ ...all, [uri]: paper })))
      .catch(() => setPapers((all) => ({ ...all, [uri]: "error" })));
  });

  // Free the PDFs' memory when the viewer closes (a tab opened with "Open PDF" keeps its own copy).
  const shown = useRef(papers);
  shown.current = papers;
  useEffect(() => () => releasePapers(Object.values(shown.current)), []);

  const retry = (uri: string) => {
    requested.current.delete(uri);
    setPapers(({ [uri]: _dropped, ...rest }) => rest);
  };

  if (!active) {
    return (
      <Card title={t.viewer.documents}>
        <Text style={[styles.text, { color: colors.textMuted }]}>{t.viewer.noDocuments}</Text>
      </Card>
    );
  }

  const loaded = papers[active.uri];
  const image = loaded && loaded !== "error" && loaded.type === "image" ? loaded.dataUrl : undefined;
  const pdf = loaded && loaded !== "error" && loaded.type === "pdf" ? loaded.blobUrl : undefined;
  return (
    <Card>
      <View style={styles.bar}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {kinds.map((k) => {
            const on = k === activeKind;
            return (
              <Pressable key={k} onPress={() => chooseKind(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.doc[k]}
                style={(state) => [styles.tab, on ? { backgroundColor: colors.accent, borderColor: colors.accent } : { backgroundColor: colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}>
                <Text style={[styles.tabLabel, { color: on ? colors.onAccent : colors.text }]}>{t.doc[k]}</Text>
              </Pressable>
            );
          })}
        </View>
        <AppButton label={zoomed ? t.viewer.fit : t.viewer.zoom} icon={zoomed ? "contract-outline" : "expand-outline"} variant="ghost" disabled={!image} onPress={() => setZoomed((z) => !z)} />
      </View>
      <PaperLabel document={active} />
      {onRemove ? <RemovePageButton key={active.id} label={t.pages.removePage} onRemove={() => onRemove(active.id)} /> : null}
      {pages.length > 1 ? (
        <View style={styles.bar}>
          <AppButton label={t.viewer.prev} icon="chevron-back" variant="secondary" disabled={index === 0} onPress={() => setPage(index - 1)} />
          <Text style={[styles.text, { color: colors.text }]} accessibilityLiveRegion="polite">{t.viewer.pageOf(index + 1, pages.length)}</Text>
          <AppButton label={t.viewer.next} icon="chevron-forward" variant="secondary" disabled={index === pages.length - 1} onPress={() => setPage(index + 1)} />
        </View>
      ) : null}
      <View style={[styles.frame, { borderColor: colors.border, backgroundColor: colors.background }]} onLayout={(e) => setFrameWidth(e.nativeEvent.layout.width)}>
        {!active.uri ? (
          <View style={styles.center}>
            <Ionicons name="document-outline" size={iconSize.lg} color={colors.textMuted} />
            <Text style={[styles.text, { color: colors.textMuted }]}>{t.viewer.noPhoto}</Text>
          </View>
        ) : loaded === undefined ? (
          <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={t.viewer.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : loaded === "error" ? (
          <View style={styles.center}>
            <Ionicons name="image-outline" size={iconSize.lg} color={colors.danger} />
            <Text style={[styles.text, { color: colors.text }]}>{t.viewer.couldNotLoad}</Text>
            <AppButton label={t.viewer.loadAgain} icon="refresh" variant="secondary" onPress={() => retry(active.uri)} />
          </View>
        ) : pdf ? (
          <View style={styles.center}>
            <Ionicons name="document-text" size={iconSize.lg} color={colors.text} />
            <Text style={[styles.text, { color: colors.text }]}>PDF</Text>
            {/* shortcut: web only; window.open shows the browser's own PDF viewer. */}
            {Platform.OS === "web" ? (
              <AppButton label={t.viewer.openPdf} icon="open-outline" variant="secondary" onPress={() => window.open(pdf, "_blank", "noopener")} />
            ) : (
              <Text style={[styles.text, { color: colors.textMuted }]}>{t.viewer.pdfInWeb}</Text>
            )}
          </View>
        ) : zoomed && frameWidth ? (
          <ScrollView horizontal>
            <Image source={{ uri: image }} style={{ width: frameWidth * 2, aspectRatio: PAGE_RATIO }} resizeMode="contain" accessibilityLabel={t.viewer.zoomed(t.doc[active.kind])} />
          </ScrollView>
        ) : (
          <Image source={{ uri: image }} style={styles.page} resizeMode="contain" accessibilityLabel={t.doc[active.kind]} />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tab: { minHeight: MIN_TOUCH_SIZE, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, justifyContent: "center" },
  tabLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body, letterSpacing: 0.6, textTransform: "uppercase" },
  frame: { borderWidth: 1, borderRadius: radius.md, overflow: "hidden" },
  page: { width: "100%", aspectRatio: PAGE_RATIO },
  center: { width: "100%", aspectRatio: PAGE_RATIO, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.lg },
  text: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body, textAlign: "center" },
});
