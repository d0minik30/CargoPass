/**
 * screens/operator/ReviewScreen.tsx
 *
 * What: the operator checks the fields read from the documents, fixes what is red, picks the
 *       plate and the driver, and approves the declaration (spec §5.2 Review).
 * Why:  every problem shows next to its field; Approve stays off until nothing blocks it.
 *       Each edit is saved on blur and the backend's new checks replace the old ones.
 */
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { CheckSummary } from "../../components/CheckSummary";
import { DOCUMENT_LABEL, DocumentViewer } from "../../components/DocumentViewer";
import { CheckLine, FieldRow, checkFor } from "../../components/FieldRow";
import { GOODS_FIELDS, GoodsLineCard } from "../../components/GoodsLineCard";
import { Screen } from "../../components/Screen";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import type { OperatorStackParamList } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { approveShipment, getShipment, listDrivers, updateShipment } from "../../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, lineHeight, spacing } from "../../theme/tokens";
import type { Driver, Shipment } from "../../types";

type Props = NativeStackScreenProps<OperatorStackParamList, "Review">;
type Patch = Parameters<typeof updateShipment>[1];

const WIDE = 1024;

/** Backend check field id → label (English, Romanian SPV term). Goods lines are named from GOODS_FIELDS. */
const FIELDS: Record<string, [string, string]> = {
  "partner.name": ["Supplier", "Furnizor"],
  "partner.country": ["Supplier country", "Țara furnizorului"],
  "partner.taxId": ["Supplier tax ID", "CIF furnizor"],
  "transport.plate": ["Truck plate", "Număr de înmatriculare"],
  "transport.carrierName": ["Carrier", "Transportator"],
  "transport.carrierCountry": ["Carrier country", "Țara transportatorului"],
  "transport.carrierCode": ["Carrier CUI", "CUI transportator"],
  "transport.date": ["Transport date", "Data transportului"],
  "route.borderCrossing": ["Border crossing", "Punct de trecere a frontierei (PTF)"],
  "route.endAddress": ["Delivery address", "Adresa de livrare"],
  documents: ["Documents", "Documente"],
};

function labelOf(field: string): string | null {
  const goods = /^goods\.(\d+)\.(\w+)$/.exec(field);
  if (goods) {
    const f = GOODS_FIELDS.find((x) => x.key === goods[2]);
    return f ? `Goods line ${Number(goods[1]) + 1}, ${f.label}` : null;
  }
  return FIELDS[field]?.[0] ?? null;
}

// codPtf names from the ANAF XSD annotation: the HU crossings (the seed uses 1) and the main BG ones.
// shortcut: not all 38; a stored code outside this list still shows as its own option.
const CROSSINGS: [number, string][] = [
  [1, "Petea (HU)"], [2, "Borș (HU)"], [3, "Vărșand (HU)"], [4, "Nădlac (HU)"], [16, "Carei (HU)"],
  [18, "Episcopia Bihor (HU)"], [37, "Nădlac 2 - A1 (HU)"], [38, "Borș 2 - A3 (HU)"], [5, "Calafat (BG)"], [9, "Giurgiu (BG)"],
];

const orNull = (v: string): string | null => (v.trim() === "" ? null : v);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ReviewScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const { shipmentId } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [driversError, setDriversError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saving" | "saved" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  // Saves run one after another, each built from the newest shipment, so two quick edits to the
  // same part (PATCH replaces whole parts) never undo each other.
  const latest = useRef<Shipment | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);

  const apply = (s: Shipment) => {
    latest.current = s;
    setShipment(s);
  };

  const load = useCallback(async () => {
    try {
      apply(await getShipment(shipmentId));
      setLoadError(null);
    } catch (caught) {
      setLoadError(errorMessage(caught));
    }
  }, [shipmentId]);

  useEffect(() => {
    void load();
    listDrivers().then(setDrivers).catch((caught) => setDriversError(errorMessage(caught)));
  }, [load]);

  const save = (build: (s: Shipment) => Patch) => {
    pending.current += 1;
    setSaveState("saving");
    setSaveError(null);
    queue.current = queue.current.then(async () => {
      let failed = false;
      try {
        apply(await updateShipment(shipmentId, build(latest.current!)));
      } catch (caught) {
        failed = true;
        setSaveError(errorMessage(caught));
      } finally {
        pending.current -= 1;
        if (pending.current === 0) setSaveState(failed ? null : "saved");
      }
    });
  };

  const setPartner = (key: keyof Shipment["partner"], upper = false) => (v: string) =>
    save((s) => ({ partner: { ...s.partner, [key]: orNull(upper ? v.toUpperCase() : v) } }));
  const setTransport = (key: keyof Shipment["transport"], upper = false) => (v: string) =>
    save((s) => ({ transport: { ...s.transport, [key]: orNull(upper ? v.toUpperCase() : v) } }));

  const approve = async () => {
    if (approving) return;
    setApproving(true);
    setApproveError(null);
    try {
      await queue.current; // edits still saving land first
      await approveShipment(shipmentId);
      navigation.navigate("Declaration", { shipmentId });
    } catch (caught) {
      setApproveError(errorMessage(caught));
      await load(); // the server re-checked: show its new checks
    } finally {
      setApproving(false);
    }
  };

  if (loadError && !shipment) return <ErrorView message={loadError} onRetry={() => void load()} />;
  if (!shipment) return <LoadingView label="Loading shipment..." />;

  const { checks, transport, route: way } = shipment;
  const row = (field: string, value: string, onChange?: (v: string) => void, hint?: string) => (
    <FieldRow label={FIELDS[field][0]} roLabel={FIELDS[field][1]} value={value} check={checkFor(checks, field)} onChange={onChange} hint={hint} />
  );

  const anaf = checks.filter((c) => c.field === "anaf");
  const attention = checks.filter((c) => c.level !== "ok" && c.field !== "anaf");
  // shortcut: ANAF refusal messages do not block Approve; the backend clears them on the next edit or approve and re-checks.
  const errors = attention.filter((c) => c.level === "error").length;
  const blockedBy =
    shipment.status !== "needs_review" ? `Only a shipment waiting for review can be approved. This one is: ${shipment.status.replace("_", " ")}.`
    : errors ? `Fix ${plural(errors, "error")} first.`
    : !transport.plate?.trim() ? "Add the truck plate first."
    : !shipment.driverId ? "Pick a driver first."
    : null;

  const crossings = CROSSINGS.some(([n]) => n === way.borderCrossing) || way.borderCrossing === null ? CROSSINGS : [...CROSSINGS, [way.borderCrossing, `Code ${way.borderCrossing}`] as [number, string]];

  const viewer = (
    <View style={wide ? styles.left : undefined}>
      <DocumentViewer documents={shipment.documents} />
    </View>
  );

  return (
    <Screen scroll>
      <View style={[styles.page, wide && styles.pageWide]}>
        {wide ? viewer : null}
        <View style={[styles.gap, wide && styles.right]}>
          {anaf.map((c, i) => <Banner key={i} tone="danger" title="ANAF refused the declaration" message={c.message} />)}
          <CheckSummary shipment={shipment} />
          {attention.length ? (
            <Card title="Needs your attention">
              {attention.map((c, i) => <CheckLine key={i} check={c} label={labelOf(c.field)} />)}
            </Card>
          ) : null}
          {loadError ? <Banner tone="warning" title="Could not refresh" message={loadError} /> : null}
          {saveError ? <Banner tone="danger" title="Could not save the change" message={saveError} /> : null}
          {saveState ? (
            <Text style={[styles.status, { color: colors.textMuted }]} accessibilityLiveRegion="polite">{saveState === "saving" ? "Saving…" : "All changes saved"}</Text>
          ) : null}

          <Card title="Operation · Tip operațiune">
            <FieldRow label="Operation type" roLabel="Tip operațiune" value="10 · Intra-EU acquisition (AIC, achiziție intracomunitară)" />
          </Card>

          <Card title="Partner · Furnizor">
            {row("partner.name", shipment.partner.name ?? "", setPartner("name"))}
            {row("partner.country", shipment.partner.country ?? "", setPartner("country", true), "2-letter code, for example DE")}
            {row("partner.taxId", shipment.partner.taxId ?? "", setPartner("taxId"))}
          </Card>

          {shipment.goods.map((line, index) => (
            <GoodsLineCard key={index} line={line} index={index} checks={checks}
              onChange={(next) => save((s) => ({ goods: s.goods.map((g, i) => (i === index ? next : g)) }))} />
          ))}
          <AppButton label="Add goods line" icon="add" variant="secondary" style={styles.alignStart}
            onPress={() => save((s) => ({ goods: [...s.goods, { description: "", ncCode: null, quantity: null, unit: null, netKg: null, grossKg: null, valueLei: null }] }))} />

          <Card title="Transport · Transport">
            {row("transport.plate", transport.plate ?? "", setTransport("plate"), "Capitals and digits, no spaces")}
            {row("transport.carrierName", transport.carrierName ?? "", setTransport("carrierName"))}
            {row("transport.carrierCountry", transport.carrierCountry ?? "", setTransport("carrierCountry", true), "2-letter code, for example RO")}
            {row("transport.carrierCode", transport.carrierCode ?? "", setTransport("carrierCode"), "Needed when the carrier is Romanian")}
            {row("transport.date", transport.date ?? "", setTransport("date"), "YYYY-MM-DD")}
            <FieldRow label="Driver" roLabel="Șofer" value={shipment.driverId ?? ""} options={drivers.map((d) => ({ value: d.id, label: d.name }))}
              onChange={(id) => save(() => ({ driverId: id }))} hint={drivers.length ? undefined : driversError ? `Could not load the drivers: ${driversError}` : "Loading drivers…"} />
          </Card>

          <Card title="Route · Traseu">
            <FieldRow label={FIELDS["route.borderCrossing"][0]} roLabel={FIELDS["route.borderCrossing"][1]} value={way.borderCrossing === null ? "" : String(way.borderCrossing)}
              check={checkFor(checks, "route.borderCrossing")} options={crossings.map(([n, name]) => ({ value: String(n), label: `${n} · ${name}` }))}
              onChange={(v) => save((s) => ({ route: { ...s.route, borderCrossing: Number(v) } }))} />
            {row("route.endAddress", way.endAddress, (v) => save((s) => ({ route: { ...s.route, endAddress: v } })), "Street, Town, for example Str. Fabricii 12, Cluj-Napoca. Only county seats are recognised for now.")}
          </Card>

          <Card title="Documents · Documente">
            {shipment.documents.map((d) => (
              <Text key={d.id} style={[styles.status, { color: colors.text }]}>
                {[DOCUMENT_LABEL[d.kind], d.number && `no. ${d.number}`, d.date].filter(Boolean).join(" · ")}
              </Text>
            ))}
            {checkFor(checks, "documents") ? <CheckLine check={checkFor(checks, "documents")!} /> : null}
            <AppButton label="Add documents" icon="document-attach-outline" variant="secondary" style={styles.alignStart} onPress={() => navigation.replace("Capture", { shipmentId })} />
          </Card>

          {approveError ? <Banner tone="danger" title="Could not approve" message={approveError} /> : null}
          {blockedBy ? <Text style={[styles.status, { color: colors.textMuted }]}>{blockedBy}</Text> : null}
          <AppButton label="Approve declaration" icon="checkmark-done" loading={approving} disabled={!!blockedBy} onPress={() => void approve()} style={styles.alignStart} />
        </View>
        {wide ? null : viewer}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 1280, alignSelf: "center", gap: spacing.lg },
  pageWide: { flexDirection: "row", alignItems: "flex-start" },
  left: { flex: 5 },
  right: { flex: 6 },
  gap: { gap: spacing.lg },
  status: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  alignStart: { alignSelf: "flex-start" },
});
