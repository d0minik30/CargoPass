/**
 * web/components/TransportEmailBox.tsx
 *
 * What: paste the buyer's transport e-mail (carrier, truck and trailer plates, date, border), see
 *       the stored one with who sent it, replace or remove it.
 * Why:  WORKFLOW Stage 2: the transport booking arrives as free text in an e-mail; Read documents
 *       reads it with the papers (FRONTEND-CHANGES §3).
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { paperLabel } from "../logic/sources";
import { errorMessage } from "../../services/apiClient";
import { setTransportRequest, type OfficeSource } from "../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { useWebStrings } from "../i18n/useWebStrings";
import { fontFamily, fontSize, iconSize, lineHeight, spacing } from "../../theme/tokens";
import type { Shipment } from "../../types";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Card } from "../../components/Card";
import { SourcePicker } from "./SourcePicker";
import { Banner } from "../../components/StateViews";

const COLLAPSED_LINES = 4;
/** A short e-mail fits in the collapsed view: no "Show all". */
const isLong = (text: string) => text.split("\n").length > COLLAPSED_LINES || text.length > 280;

/** `onDirty` tells the screen when the e-mail is not settled (pasted text not saved, or a save / remove on its
 *  way): Capture holds Read documents until it is. */
/** `collapsible` (Review): with no e-mail yet, only an "Add transport e-mail" button until the operator opens it. */
/** `shipment` null (a new shipment on Capture): `ensureShipment` creates it when the e-mail is saved. */
export function TransportEmailBox({ shipment, ensureShipment, onSaved, onDirty, collapsible = false }: {
  shipment: Shipment | null;
  ensureShipment?: () => Promise<Shipment>;
  onSaved: (s: Shipment) => void;
  onDirty?: (dirty: boolean) => void;
  collapsible?: boolean;
}) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const stored = shipment?.transportRequest ?? null;
  const [text, setText] = useState("");
  const [source, setSource] = useState<OfficeSource>("buyer");
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const dirty = !!text.trim() || busy !== null;
  useEffect(() => onDirty?.(dirty), [dirty, onDirty]);

  if (shipment && shipment.status !== "draft" && shipment.status !== "needs_review") return null;

  const send = async (body: string, kind: "save" | "remove") => {
    if (busy) return;
    setBusy(kind);
    setError(null);
    try {
      const id = shipment?.id ?? (await ensureShipment!()).id;
      onSaved(await setTransportRequest(id, body, kind === "save" ? source : undefined));
      setText("");
      setEditing(false);
      setExpanded(false);
    } catch (caught) {
      setError({ title: kind === "save" ? t.email.couldNotSave : t.email.couldNotRemove, message: errorMessage(caught) });
    } finally {
      setBusy(null);
    }
  };

  const showForm = !stored || editing;
  if (collapsible && !stored && !opened) {
    return <AppButton label={t.email.add} icon="mail-outline" variant="secondary" onPress={() => setOpened(true)} style={styles.start} />;
  }
  return (
    <Card title={t.email.title}>
      {stored && !editing ? (
        <View style={styles.gap}>
          <View style={styles.row}>
            <Ionicons name="mail-outline" size={iconSize.sm} color={colors.textMuted} />
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {paperLabel({ id: "request", kind: "invoice", uri: "", source: stored.source, addedBy: stored.addedBy, addedAt: stored.addedAt }, t.sources)}
            </Text>
          </View>
          <Text selectable style={[styles.body, { color: colors.text }]} numberOfLines={expanded ? undefined : COLLAPSED_LINES}>{stored.text}</Text>
          <View style={styles.actions}>
            {isLong(stored.text) ? (
              <AppButton label={expanded ? t.email.showLess : t.email.showAll} icon={expanded ? "chevron-up" : "chevron-down"} variant="ghost" onPress={() => setExpanded((e) => !e)} />
            ) : null}
            <AppButton label={t.email.replace} icon="create-outline" variant="secondary" disabled={!!busy} onPress={() => { setText(stored.text); setSource(stored.source); setEditing(true); }} />
            <AppButton label={t.email.remove} icon="trash-outline" variant="secondary" loading={busy === "remove"} disabled={!!busy} onPress={() => void send("", "remove")} />
          </View>
        </View>
      ) : null}
      {showForm ? (
        <View style={styles.gap}>
          <Text style={[styles.meta, { color: colors.textMuted }]}>{t.email.paste}</Text>
          <AppTextField label={t.email.text} value={text} onChangeText={setText} multiline maxLength={20000} placeholder={t.email.placeholder} />
          <SourcePicker value={source} onChange={setSource} about={t.email.about} />
          <View style={styles.actions}>
            <AppButton label={t.email.save} icon="save-outline" loading={busy === "save"} disabled={!text.trim() || !!busy} onPress={() => void send(text, "save")} />
            {editing ? <AppButton label={t.common.cancel} variant="ghost" disabled={!!busy} onPress={() => { setEditing(false); setText(""); }} /> : null}
          </View>
        </View>
      ) : null}
      {error ? <Banner tone="danger" title={error.title} message={error.message} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: "flex-start" },
  gap: { gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  meta: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  body: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
