/**
 * screens/operator/ReviewScreen.tsx
 *
 * What: the operator checks the fields read from the documents, fixes what is red, picks the
 *       plate and the driver, and approves the declaration (spec §5.2 Review).
 * Why:  every problem shows next to its field; Approve stays off until nothing blocks it.
 *       Each edit is saved on blur and the backend's new checks replace the old ones.
 */
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { CheckSummary } from "../../components/CheckSummary";
import { TransportEmailBox } from "../../components/TransportEmailBox";
import { DOCUMENT_LABEL, DocumentViewer } from "../../components/DocumentViewer";
import { CheckLine, FieldRow, checkFor } from "../../components/FieldRow";
import { focusRing } from "../../components/focusRing";
import { GOODS_FIELDS, GoodsLineCard } from "../../components/GoodsLineCard";
import { Screen } from "../../components/Screen";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import type { OperatorStackParamList } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { approveShipment, getShipment, listDrivers, updateShipment } from "../../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, spacing } from "../../theme/tokens";
import { BORDER_CROSSINGS } from "../../operator/borderCrossings";
import { needsUit } from "../../operator/inbox";
import { parseNumber } from "../../operator/parseNumber";
import { fieldSourceLine } from "../../operator/sources";
import type { Driver, FieldCheck, FieldSource, FieldSourceKey, GoodsLine, Shipment } from "../../types";

type Props = NativeStackScreenProps<OperatorStackParamList, "Review">;
type Build = (s: Shipment) => Parameters<typeof updateShipment>[1];

const WIDE = 1024;

/** Backend check field id → label (English, Romanian SPV term). Goods lines are named from GOODS_FIELDS. */
const FIELDS: Record<string, [string, string]> = {
  "partner.name": ["Supplier", "Furnizor"],
  "partner.country": ["Supplier country", "Țara furnizorului"],
  "partner.taxId": ["Supplier tax ID", "CIF furnizor"],
  "transport.plate": ["Truck plate", "Număr de înmatriculare"],
  "transport.trailerPlate": ["Trailer plate", "Număr remorcă"],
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


const orNull = (v: string): string | null => (v.trim() === "" ? null : v);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Quiet "where this came from" lines at the top of a group; a paper that is on the shipment opens in the viewer. */
function SourceLines({ items, documents, onOpen }: {
  items: { label?: string; source?: FieldSource }[];
  documents: Shipment["documents"];
  onOpen: (documentId: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <>
      {items.map(({ label, source }, i) => {
        const line = fieldSourceLine(source);
        if (!source || !line) return null;
        const text = [label, line].filter(Boolean).join(" ").replace(/^./, (c) => c.toUpperCase());
        const documentId = source.documentId && documents.some((d) => d.id === source.documentId) ? source.documentId : null;
        const icon = source.from === "operator" ? "create-outline" : source.from === "driver" ? "person-outline" : "document-text-outline";
        const content = (
          <>
            <Ionicons name={icon} size={iconSize.sm} color={documentId ? colors.primary : colors.textMuted} />
            <Text style={[styles.source, { color: documentId ? colors.primary : colors.textMuted }, documentId && styles.link]}>{text}</Text>
          </>
        );
        return documentId ? (
          <Pressable key={i} onPress={() => onOpen(documentId)} accessibilityRole="link" accessibilityLabel={`${text}, show the paper`}
            style={(state) => [styles.sourceRow, styles.sourceLink, focusRing(state, colors.text)]}>
            {content}
          </Pressable>
        ) : (
          <View key={i} style={styles.sourceRow}>{content}</View>
        );
      })}
    </>
  );
}

export function ReviewScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const { shipmentId } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [allCrossings, setAllCrossings] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const viewerY = useRef(0);
  const [driversError, setDriversError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saving" | "done" | null>(null);
  /** Field id → why its change is not saved (refused by the server, or not a number). */
  const [unsaved, setUnsaved] = useState<Record<string, string>>({});
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  // The paper the viewer shows; n makes a second tap on the same source jump back to it.
  const [focus, setFocus] = useState<{ id?: string; n: number }>({ n: 0 });
  // Saves run one after another, each built from the newest shipment, so two quick edits to the
  // same part (PATCH replaces whole parts) never undo each other.
  const latest = useRef<Shipment | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  // Same keys as `unsaved`, read by approve() (state in its closure would be stale); null = nothing to retry.
  const failures = useRef(new Map<string, Build | null>());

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

  const fail = (field: string, message: string, build: Build | null) => {
    failures.current.set(field, build);
    setUnsaved((all) => ({ ...all, [field]: message }));
  };
  const clear = (field: string) => {
    failures.current.delete(field);
    setUnsaved(({ [field]: _done, ...rest }) => rest);
  };

  /** Queues the change of one field (`field` = its check id); a refused change stays marked on that field. */
  const save = (field: string, build: Build) => {
    pending.current += 1;
    setSaveState("saving");
    queue.current = queue.current.then(async () => {
      try {
        apply(await updateShipment(shipmentId, build(latest.current!)));
        clear(field);
      } catch (caught) {
        fail(field, `Not saved: ${errorMessage(caught)}`, build);
      } finally {
        pending.current -= 1;
        if (pending.current === 0) setSaveState("done");
      }
    });
  };
  const retryAll = () => failures.current.forEach((build, field) => build && save(field, build));

  const setPartner = (key: keyof Shipment["partner"], upper = false) => (v: string) =>
    save(`partner.${key}`, (s) => ({ partner: { ...s.partner, [key]: orNull(upper ? v.toUpperCase() : v) } }));
  const setTransport = (key: keyof Shipment["transport"], upper = false) => (v: string) =>
    save(`transport.${key}`, (s) => ({ transport: { ...s.transport, [key]: orNull(upper ? v.toUpperCase() : v) } }));
  const setGoods = (index: number) => (key: keyof GoodsLine, text: string) => {
    const field = `goods.${index}.${key}`;
    let value: string | number | null = key === "description" ? text : orNull(text);
    if (GOODS_FIELDS.find((f) => f.key === key)?.numeric) {
      const n = parseNumber(text);
      if (n === undefined) return fail(field, "Write the number without thousands separators, for example 1240.5", null);
      value = n;
    }
    save(field, (s) => ({ goods: s.goods.map((g, i) => (i === index ? { ...g, [key]: value } : g)) }));
  };

  const approve = async () => {
    if (approving) return;
    setApproving(true);
    setApproveError(null);
    try {
      await queue.current; // edits still saving land first
      if (failures.current.size) {
        setApproveError("A change is not saved, so the declaration would use the old value. Fix the marked field first.");
        return;
      }
      const approved = await approveShipment(shipmentId);
      navigation.navigate(needsUit(approved) ? "Declaration" : "ShipmentDetail", { shipmentId });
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
  // Unsaved changes show on their field like an error check, ahead of the server's checks.
  const shown: FieldCheck[] = [...Object.entries(unsaved).map(([field, message]) => ({ field, level: "error" as const, message })), ...checks];
  const unsavedCount = Object.keys(unsaved).length;
  const row = (field: string, value: string, onChange?: (v: string) => void, hint?: string) => (
    <FieldRow label={FIELDS[field][0]} roLabel={FIELDS[field][1]} value={value} check={checkFor(shown, field)} onChange={onChange} hint={hint} />
  );

  const anaf = checks.filter((c) => c.field === "anaf");
  // Goods notes have their own card, so they are not listed here a second time.
  const attention = checks.filter((c) => c.level !== "ok" && c.field !== "anaf" && c.field !== "goods");
  // shortcut: ANAF refusal messages do not block Approve; the backend clears them on the next edit or approve and re-checks.
  // Counted from every check (goods ones included), not from the shorter attention list.
  const errors = checks.filter((c) => c.level === "error" && c.field !== "anaf").length;
  const blockedBy =
    shipment.status !== "needs_review" ? `Only a shipment waiting for review can be approved. This one is: ${shipment.status.replace("_", " ")}.`
    : unsavedCount ? `${plural(unsavedCount, "change")} not saved. Fix the field marked "Not saved" or try saving again.`
    : errors ? `Fix ${plural(errors, "error")} first.`
    : !transport.plate?.trim() ? "Add the truck plate first."
    : !shipment.driverId ? "Pick a driver first."
    : null;

  // All 38 of ANAF's crossings; by default the Hungarian ones (where EU road imports arrive) plus the current pick.
  const crossings = BORDER_CROSSINGS.filter(([n, , side]) => allCrossings || side === "HU" || n === way.borderCrossing);
  const unknownCrossing = way.borderCrossing !== null && !BORDER_CROSSINGS.some(([n]) => n === way.borderCrossing);

  const viewer = (
    <View style={wide ? styles.left : undefined} onLayout={(e) => { viewerY.current = e.nativeEvent.layout.y; }}>
      <DocumentViewer documents={shipment.documents} focusId={focus.id} focusNonce={focus.n} />
    </View>
  );
  const sources = (items: { label?: string; key: FieldSourceKey }[]) => (
    <SourceLines items={items.map(({ label, key }) => ({ label, source: shipment.fieldSources?.[key] }))} documents={shipment.documents}
      onOpen={(id) => {
        setFocus((f) => ({ id, n: f.n + 1 }));
        // On a narrow screen the viewer sits below the form: bring it into view.
        if (!wide) scrollRef.current?.scrollTo({ y: viewerY.current, animated: true });
      }} />
  );
  const goodsNotes = checks.filter((c) => c.field === "goods");

  return (
    <Screen scroll scrollRef={scrollRef}>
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
          {saveState || unsavedCount ? (
            <Text style={[styles.status, { color: unsavedCount && saveState !== "saving" ? colors.danger : colors.textMuted }]} accessibilityLiveRegion="polite">
              {saveState === "saving" ? "Saving…" : unsavedCount ? `${plural(unsavedCount, "change")} not saved, marked below` : "All changes saved"}
            </Text>
          ) : null}

          <Card title="Operation · Tip operațiune">
            <FieldRow label="Operation type" roLabel="Tip operațiune" value="10 · Intra-EU acquisition (AIC, achiziție intracomunitară)" />
          </Card>

          <Card title="Partner · Furnizor">
            {sources([{ key: "partner" }])}
            {row("partner.name", shipment.partner.name ?? "", setPartner("name"))}
            {row("partner.country", shipment.partner.country ?? "", setPartner("country", true), "2-letter code, for example DE")}
            {row("partner.taxId", shipment.partner.taxId ?? "", setPartner("taxId"))}
          </Card>

          {goodsNotes.length || shipment.fieldSources?.goods ? (
            <Card title="Goods notes">
              {sources([{ key: "goods" }])}
              {goodsNotes.map((c, i) => <CheckLine key={i} check={c} />)}
            </Card>
          ) : null}
          {shipment.goods.map((line, index) => (
            <GoodsLineCard key={index} line={line} index={index} checks={shown} onChange={setGoods(index)} />
          ))}
          <AppButton label="Add goods line" icon="add" variant="secondary" style={styles.alignStart}
            onPress={() => save("goods.add", (s) => ({ goods: [...s.goods, { description: "", ncCode: null, quantity: null, unit: null, netKg: null, grossKg: null, valueLei: null }] }))} />

          <Card title="Transport · Transport">
            {sources([{ label: "Plate", key: "transport.plate" }, { label: "Trailer plate", key: "transport.trailerPlate" }, { label: "Carrier", key: "transport.carrier" }, { label: "Date", key: "transport.date" }, { label: "Driver", key: "driverId" }])}
            {row("transport.plate", transport.plate ?? "", setTransport("plate"), "Capitals and digits, no spaces")}
            {row("transport.trailerPlate", transport.trailerPlate ?? "", setTransport("trailerPlate", true), "Optional. Capitals and digits, no spaces")}
            {row("transport.carrierName", transport.carrierName ?? "", setTransport("carrierName"))}
            {row("transport.carrierCountry", transport.carrierCountry ?? "", setTransport("carrierCountry", true), "2-letter code, for example RO")}
            {row("transport.carrierCode", transport.carrierCode ?? "", setTransport("carrierCode"), "Needed when the carrier is Romanian")}
            {row("transport.date", transport.date ?? "", setTransport("date"), "YYYY-MM-DD")}
            <FieldRow label="Driver" roLabel="Șofer" value={shipment.driverId ?? ""} check={checkFor(shown, "driverId")} options={drivers.map((d) => ({ value: d.id, label: d.name }))}
              onChange={(id) => save("driverId", () => ({ driverId: id }))} hint={drivers.length ? undefined : driversError ? `Could not load the drivers: ${driversError}` : "Loading drivers…"} />
          </Card>

          <Card title="Route · Traseu">
            {sources([{ label: "Delivery address", key: "route.endAddress" }, { label: "Border crossing", key: "route.borderCrossing" }])}
            <FieldRow label={FIELDS["route.borderCrossing"][0]} roLabel={FIELDS["route.borderCrossing"][1]} value={way.borderCrossing === null ? "" : String(way.borderCrossing)}
              check={checkFor(shown, "route.borderCrossing")} options={[...crossings.map(([n, name, side]) => ({ value: String(n), label: side ? `${n} · ${name} (${side})` : `${n} · ${name}` })), ...(unknownCrossing ? [{ value: String(way.borderCrossing), label: `Code ${way.borderCrossing}` }] : [])]}
              onChange={(v) => save("route.borderCrossing", (s) => ({ route: { ...s.route, borderCrossing: Number(v) } }))} />
            {allCrossings ? null : <AppButton label="Show all 38 crossings" icon="list-outline" variant="ghost" onPress={() => setAllCrossings(true)} style={styles.alignStart} />}
            {row("route.endAddress", way.endAddress, (v) => save("route.endAddress", (s) => ({ route: { ...s.route, endAddress: v } })), "Street, Town, for example Str. Fabricii 12, Cluj-Napoca. Only county seats are recognised for now.")}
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

          <TransportEmailBox shipment={shipment} onSaved={setShipment} />

          {approveError ? <Banner tone="danger" title="Could not approve" message={approveError} /> : null}
          {blockedBy ? <Text style={[styles.status, { color: unsavedCount ? colors.danger : colors.textMuted }]}>{blockedBy}</Text> : null}
          {[...failures.current.values()].some(Boolean) ? <AppButton label="Try saving again" icon="refresh" variant="secondary" onPress={retryAll} style={styles.alignStart} /> : null}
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
  sourceRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  sourceLink: { minHeight: MIN_TOUCH_SIZE, alignSelf: "flex-start" },
  source: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small },
  link: { textDecorationLine: "underline" },
});
