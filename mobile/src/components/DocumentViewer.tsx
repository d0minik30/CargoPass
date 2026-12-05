/**
 * components/DocumentViewer.tsx
 *
 * What: the shipment's documents beside the fields: newest invoice, CMR and delivery note,
 *       one at a time, with a switch between them and a 2x zoom.
 * Why:  the operator checks each field against the paper without leaving the Review screen.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { fetchDocumentImage } from "../services/shipments";
import { useTheme } from "../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../theme/tokens";
import type { DocumentKind, ShipmentDocument } from "../types";
import { AppButton } from "./AppButton";
import { Card } from "./Card";
import { focusRing } from "./focusRing";
import { FromDriver } from "./FromDriver";

export const DOCUMENT_LABEL: Record<DocumentKind, string> = { invoice: "Invoice · Factură", cmr: "CMR", aviz: "Delivery note · Aviz" };
const KINDS: DocumentKind[] = ["invoice", "cmr", "aviz"];
const PAGE_RATIO = 3 / 4; // portrait A4-ish frame

export function DocumentViewer({ documents }: { documents: ShipmentDocument[] }) {
  const { colors } = useTheme();
  const newest = KINDS.map((kind) => documents.filter((d) => d.kind === kind).pop()).filter((d): d is ShipmentDocument => !!d);
  const [kind, setKind] = useState<DocumentKind | null>(null);
  const [images, setImages] = useState<Record<string, string | "error">>({});
  const [zoomed, setZoomed] = useState(false);
  const [frameWidth, setFrameWidth] = useState(0);
  const requested = useRef(new Set<string>());
  const active = newest.find((d) => d.kind === kind) ?? newest[0];

  // The photos need the login header, so each is fetched once and shown as a data URL.
  useEffect(() => {
    for (const { uri } of newest) {
      if (!uri || requested.current.has(uri)) continue;
      requested.current.add(uri);
      fetchDocumentImage(uri)
        .then((url) => setImages((all) => ({ ...all, [uri]: url })))
        .catch(() => setImages((all) => ({ ...all, [uri]: "error" })));
    }
  });

  const retry = (uri: string) => {
    requested.current.delete(uri);
    setImages(({ [uri]: _dropped, ...rest }) => rest);
  };

  if (!active) {
    return (
      <Card title="Documents">
        <Text style={[styles.text, { color: colors.textMuted }]}>No documents added yet.</Text>
      </Card>
    );
  }

  const image = images[active.uri];
  return (
    <Card>
      <View style={styles.bar}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {newest.map((d) => {
            const on = d === active;
            return (
              <Pressable key={d.kind} onPress={() => setKind(d.kind)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={DOCUMENT_LABEL[d.kind]}
                style={(state) => [styles.tab, on ? { backgroundColor: colors.accent, borderColor: colors.accent } : { backgroundColor: colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}>
                <Text style={[styles.tabLabel, { color: on ? colors.onAccent : colors.text }]}>{DOCUMENT_LABEL[d.kind]}</Text>
              </Pressable>
            );
          })}
          {active.byDriver ? <FromDriver /> : null}
        </View>
        <AppButton label={zoomed ? "Fit page" : "Zoom in"} icon={zoomed ? "contract-outline" : "expand-outline"} variant="ghost" disabled={!image || image === "error"} onPress={() => setZoomed((z) => !z)} />
      </View>
      <View style={[styles.frame, { borderColor: colors.border, backgroundColor: colors.background }]} onLayout={(e) => setFrameWidth(e.nativeEvent.layout.width)}>
        {!active.uri ? (
          <View style={styles.center}>
            <Ionicons name="document-outline" size={iconSize.lg} color={colors.textMuted} />
            <Text style={[styles.text, { color: colors.textMuted }]}>No photo stored for this document.</Text>
          </View>
        ) : image === undefined ? (
          <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel="Loading the document">
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : image === "error" ? (
          <View style={styles.center}>
            <Ionicons name="image-outline" size={iconSize.lg} color={colors.danger} />
            <Text style={[styles.text, { color: colors.text }]}>Could not load the document.</Text>
            <AppButton label="Load again" icon="refresh" variant="secondary" onPress={() => retry(active.uri)} />
          </View>
        ) : zoomed && frameWidth ? (
          <ScrollView horizontal>
            <Image source={{ uri: image }} style={{ width: frameWidth * 2, aspectRatio: PAGE_RATIO }} resizeMode="contain" accessibilityLabel={`${DOCUMENT_LABEL[active.kind]}, zoomed in`} />
          </ScrollView>
        ) : (
          <Image source={{ uri: image }} style={styles.page} resizeMode="contain" accessibilityLabel={DOCUMENT_LABEL[active.kind]} />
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
