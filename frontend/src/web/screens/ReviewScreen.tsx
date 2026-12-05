/**
 * web/screens/ReviewScreen.tsx
 *
 * What: the operator checks the fields read from the documents, fixes what is red, picks the
 *       plate and the driver, and approves the declaration (spec §5.2 Review).
 * Why:  every problem shows next to its field; Approve stays off until nothing blocks it.
 *       Each edit is saved on blur and the backend's new checks replace the old ones.
 */
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { AddDriverForm } from "../components/AddDriverForm";
import { CheckSummary } from "../components/CheckSummary";
import { TransportEmailBox } from "../components/TransportEmailBox";
import { DocumentViewer } from "../components/DocumentViewer";
import { CheckLine, FieldRow, checkFor } from "../components/FieldRow";
import { focusRing } from "../../components/focusRing";
import { GOODS_FIELDS, GoodsLineCard } from "../components/GoodsLineCard";
import { Screen } from "../../components/Screen";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import type { OperatorStackParamList } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { approveShipment, getShipment, listDrivers, removeDocument, updateShipment } from "../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, spacing } from "../../theme/tokens";
import { BORDER_CROSSINGS } from "../logic/borderCrossings";
import { needsUit } from "../logic/inbox";
import { canRemovePages } from "../logic/pages";
import { parseNumber } from "../logic/parseNumber";
import { fieldSourceLine } from "../logic/sources";
import type { Driver, FieldCheck, FieldSource, FieldSourceKey, GoodsLine, Shipment } from "../../types";
import { useWebStrings } from "../i18n/useWebStrings";
import type { WebStrings } from "../i18n/strings";
import { useLang } from "../../i18n/LanguageContext";
import type { Lang } from "../../app/i18n/strings";

type Props = NativeStackScreenProps<OperatorStackParamList, "Review">;
type Build = (s: Shipment) => Parameters<typeof updateShipment>[1];

/** Review is bands of cards across the page; the paper opens in a side panel this wide at most. */
const PANEL_MAX = 760;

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

/** In Romanian a field is named by its ANAF form term alone. */
function labelOf(field: string, t: WebStrings, lang: Lang): string | null {
  const goods = /^goods\.(\d+)\.(\w+)$/.exec(field);
  if (goods) {
    const f = GOODS_FIELDS.find((x) => x.key === goods[2]);
    return f ? t.review.goodsLine(Number(goods[1]) + 1, lang === "ro" ? f.ro : f.label) : null;
  }
  return FIELDS[field]?.[lang === "ro" ? 1 : 0] ?? null;
}


const orNull = (v: string): string | null => (v.trim() === "" ? null : v);

/** Quiet "where this came from" lines at the top of a group; a paper that is on the shipment opens in the viewer. */
/** Where a value came from, on its label line: "from the CMR" (a link that opens that page) or "typed by …". */
function SourceTag({ source, documents, onOpen }: { source?: FieldSource; documents: Shipment["documents"]; onOpen: (documentId: string) => void }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const line = fieldSourceLine(source, t.sources);
  if (!source || !line) return null;
  const documentId = source.documentId && documents.some((d) => d.id === source.documentId) ? source.documentId : null;
  const icon = source.from === "operator" ? "create-outline" : source.from === "driver" ? "person-outline" : "document-text-outline";
  const tint = documentId ? colors.primary : colors.textMuted;
  const content = (
    <>
      <Ionicons name={icon} size={iconSize.sm} color={tint} />
      <Text style={[styles.source, { color: tint }, documentId && styles.link]}>{line}</Text>
    </>
  );
  return documentId ? (
    <Pressable onPress={() => onOpen(documentId)} accessibilityRole="link" accessibilityLabel={t.review.showPaper(line)} hitSlop={spacing.sm}
      style={(state) => [styles.sourceRow, focusRing(state, colors.text)]}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.sourceRow}>{content}</View>
  );
}

export function ReviewScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const lang = useLang();
  const { width } = useWindowDimensions();
  const [pageWidth, setPageWidth] = useState(0);
  const [paperOpen, setPaperOpen] = useState(false);
  const { shipmentId } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<Driver[] | null>(null); // null: still loading
  const [addingDriver, setAddingDriver] = useState(false);
  const [allCrossings, setAllCrossings] = useState(false);
  const [editCrossing, setEditCrossing] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [driversError, setDriversError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saving" | "done" | null>(null);
  /** Field id → why its change is not saved (refused by the server, or not a number). */
  const [unsaved, setUnsaved] = useState<Record<string, string>>({});
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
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
        fail(field, t.review.notSaved(errorMessage(caught)), build);
      } finally {
        pending.current -= 1;
        if (pending.current === 0) setSaveState("done");
      }
    });
  };
  /** Runs after the saves already queued, so a late PATCH answer cannot bring the removed page back. */
  const removePage = (documentId: string) => {
    const run = queue.current.then(async () => { apply(await removeDocument(shipmentId, documentId)); });
    queue.current = run.catch(() => {}); // a failed remove must not stop later saves
    return run; // the caller still sees the failure
  };
  const retryAll = () => failures.current.forEach((build, field) => build && save(field, build));

  const setPartner = (key: keyof Shipment["partner"], upper = false) => (v: string) =>
    save(`partner.${key}`, (s) => ({ partner: { ...s.partner, [key]: orNull(upper ? v.toUpperCase() : v) } }));
  const setTransport = (key: keyof Shipment["transport"], upper = false) => (v: string) =>
    save(`transport.${key}`, (s) => ({ transport: { ...s.transport, [key]: orNull(upper ? v.toUpperCase() : v) } }));
  // shortcut: one rate day for all goods lines (the first dated invoice); a line from a second invoice of another day would need its own date, add it if that case shows up.
  const invoiceDate = shipment?.documents.find((d) => d.kind === "invoice" && d.date)?.date;
  const setGoods = (index: number) => (key: keyof GoodsLine, text: string) => {
    const field = `goods.${index}.${key}`;
    let value: string | number | null = key === "description" ? text : orNull(text);
    if (GOODS_FIELDS.find((f) => f.key === key)?.numeric) {
      const n = parseNumber(text);
      if (n === undefined) return fail(field, t.review.noThousands, null);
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
        setApproveError(t.review.unsavedApprove);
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

  // "Show paper" in the header: the paper opens in a side panel, so the bands keep the full width.
  const paperCount = shipment?.documents.length ?? 0;
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (paperCount ? <AppButton label={t.review.paper} icon="document-text-outline" variant="ghost" onPress={() => setPaperOpen(true)} /> : null),
    });
  }, [navigation, paperCount, t]);

  if (loadError && !shipment) return <ErrorView message={loadError} onRetry={() => void load()} />;
  if (!shipment) return <LoadingView label={t.common.loadingShipment} />;

  const { checks, transport, route: way } = shipment;
  // Unsaved changes show on their field like an error check, ahead of the server's checks.
  const shown: FieldCheck[] = [...Object.entries(unsaved).map(([field, message]) => ({ field, level: "error" as const, message })), ...checks];
  const unsavedCount = Object.keys(unsaved).length;
  const row = (field: string, value: string, onChange?: (v: string) => void, hint?: string, from?: FieldSourceKey) => (
    <FieldRow label={FIELDS[field][0]} roLabel={FIELDS[field][1]} value={value} check={checkFor(shown, field)} onChange={onChange} hint={hint} source={from ? tag(from) : undefined} />
  );

  const anaf = checks.filter((c) => c.field === "anaf");
  // Goods notes have their own card, so they are not listed here a second time.
  const attention = checks.filter((c) => c.level !== "ok" && c.field !== "anaf" && c.field !== "goods");
  // shortcut: ANAF refusal messages do not block Approve; the backend clears them on the next edit or approve and re-checks.
  // Counted from every check (goods ones included), not from the shorter attention list.
  const errors = checks.filter((c) => c.level === "error" && c.field !== "anaf").length;
  const blockedBy =
    shipment.status !== "needs_review" ? t.review.onlyReview(t.status[shipment.status])
    : unsavedCount ? t.review.unsaved(unsavedCount)
    : errors ? t.review.fixErrors(errors)
    : !transport.plate?.trim() ? t.review.addPlate
    : !shipment.driverId ? t.review.pickDriver
    : null;

  // All 38 of ANAF's crossings; by default the Hungarian ones (where EU road imports arrive) plus the current pick.
  const crossings = BORDER_CROSSINGS.filter(([n, , side]) => allCrossings || side === "HU" || n === way.borderCrossing);
  const unknownCrossing = way.borderCrossing !== null && !BORDER_CROSSINGS.some(([n]) => n === way.borderCrossing);

  // Cards of one band sit side by side: goods up to 3 a row, the other bands 2, one column when narrow.
  const columns = (max: number) => Math.min(max, pageWidth >= 1100 ? 3 : pageWidth >= 720 ? 2 : 1);
  const across = (max: number): ViewStyle | undefined => {
    const n = columns(max);
    return pageWidth ? { width: (pageWidth - (n - 1) * spacing.lg) / n } : undefined;
  };
  const closePaper = () => setPaperOpen(false);
  const tag = (key: FieldSourceKey) => (
    <SourceTag source={shipment.fieldSources?.[key]} documents={shipment.documents} onOpen={(id) => {
      setFocus((f) => ({ id, n: f.n + 1 }));
      setPaperOpen(true);
    }} />
  );
  const goodsNotes = checks.filter((c) => c.field === "goods");
  const goodsProblems = goodsNotes.filter((c) => c.level !== "ok");
  const goodsOk = goodsNotes.filter((c) => c.level === "ok");
  const chosenCrossing = BORDER_CROSSINGS.find(([n]) => n === way.borderCrossing);

  return (
    <Screen scroll>
      <View style={styles.page} onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}>
          {anaf.map((c, i) => <Banner key={i} tone="danger" title={t.common.anafRefused} message={c.message} />)}
          {loadError ? <Banner tone="warning" title={t.common.couldNotRefresh} message={loadError} /> : null}
          {saveState || unsavedCount ? (
            <Text style={[styles.status, { color: unsavedCount && saveState !== "saving" ? colors.danger : colors.textMuted }]} accessibilityLiveRegion="polite">
              {saveState === "saving" ? t.review.saving : unsavedCount ? t.review.unsavedBelow(unsavedCount) : t.review.allSaved}
            </Text>
          ) : null}

          <View style={styles.band}>
            <View style={across(attention.length ? 2 : 1)}><CheckSummary shipment={shipment} /></View>
            {attention.length ? (
              <Card style={across(2)} title={t.review.attention}>
                {attention.map((c, i) => <CheckLine key={i} check={c} label={labelOf(c.field, t, lang)} />)}
              </Card>
            ) : null}
          </View>

          <View style={styles.band}>
            <Card style={across(2)} title={t.review.cardPartner}>
              {row("partner.name", shipment.partner.name ?? "", setPartner("name"), undefined, "partner")}
              {row("partner.country", shipment.partner.country ?? "", setPartner("country", true), t.review.hintCountry)}
              {row("partner.taxId", shipment.partner.taxId ?? "", setPartner("taxId"))}
            </Card>

            <Card style={across(2)} title={t.review.cardDocuments}>
              {shipment.documents.map((d) => (
                <Text key={d.id} style={[styles.status, { color: colors.text }]}>
                  {[t.doc[d.kind], d.number && t.review.docNo(d.number), d.date].filter(Boolean).join(" · ")}
                </Text>
              ))}
              {checkFor(checks, "documents") ? <CheckLine check={checkFor(checks, "documents")!} /> : null}
              <AppButton label={t.review.addDocuments} icon="document-attach-outline" variant="secondary" style={styles.alignStart} onPress={() => navigation.replace("Capture", { shipmentId })} />
            </Card>
          </View>

          {goodsNotes.length || shipment.fieldSources?.goods ? (
            <Card title={t.review.goodsNotes}>
              {tag("goods")}
              {goodsProblems.map((c, i) => <CheckLine key={i} check={c} />)}
              {goodsOk.length ? (
                <AppButton label={t.review.notes(goodsOk.length)} icon={showNotes ? "chevron-up" : "chevron-down"} variant="ghost" onPress={() => setShowNotes((v) => !v)} style={styles.alignStart} />
              ) : null}
              {showNotes ? goodsOk.map((c, i) => <CheckLine key={`ok${i}`} check={c} />) : null}
            </Card>
          ) : null}
          <View style={styles.band}>
            {shipment.goods.map((line, index) => (
              <GoodsLineCard key={index} line={line} index={index} checks={shown} onChange={setGoods(index)} rateDate={invoiceDate} style={across(3)} />
            ))}
          </View>
          <AppButton label={t.review.addGoods} icon="add" variant="secondary" style={styles.alignStart}
            onPress={() => save("goods.add", (s) => ({ goods: [...s.goods, { description: "", ncCode: null, quantity: null, unit: null, netKg: null, grossKg: null, valueLei: null }] }))} />
          {/* With no goods line the "add at least one" error has no field to stand under: it stands at the button. */}
          {shipment.goods.length === 0 && checkFor(shown, "goods.0.description") ? <CheckLine check={checkFor(shown, "goods.0.description")!} /> : null}

          <View style={styles.band}>
            <Card style={across(2)} title={t.review.cardTransport}>
              {row("transport.plate", transport.plate ?? "", setTransport("plate"), t.review.hintPlate, "transport.plate")}
              {row("transport.trailerPlate", transport.trailerPlate ?? "", setTransport("trailerPlate", true), t.review.hintTrailer, "transport.trailerPlate")}
              {row("transport.carrierName", transport.carrierName ?? "", setTransport("carrierName"), undefined, "transport.carrier")}
              {row("transport.carrierCountry", transport.carrierCountry ?? "", setTransport("carrierCountry", true), "2-letter code, for example RO")}
              {row("transport.carrierCode", transport.carrierCode ?? "", setTransport("carrierCode"), t.review.hintCarrierCode)}
              {row("transport.date", transport.date ?? "", setTransport("date"), "YYYY-MM-DD", "transport.date")}
              <FieldRow label={t.review.driver} value={shipment.driverId ?? ""} check={checkFor(shown, "driverId")} source={tag("driverId")} options={(drivers ?? []).map((d) => ({ value: d.id, label: d.name }))}
                onChange={(id) => save("driverId", () => ({ driverId: id }))}
                hint={driversError ? t.review.driversError(driversError) : drivers === null ? t.review.loadingDrivers : drivers.length ? undefined : t.drivers.none} />
              {addingDriver ? (
                <AddDriverForm onCancel={() => setAddingDriver(false)} onAdded={(d) => {
                  setAddingDriver(false);
                  setDrivers((all) => [...(all ?? []), d]);
                  listDrivers().then(setDrivers).catch(() => undefined); // the added one is already listed
                  save("driverId", () => ({ driverId: d.id }));
                }} />
              ) : (
                <AppButton label={t.drivers.add} icon="person-add-outline" variant="ghost" onPress={() => setAddingDriver(true)} style={styles.alignStart} />
              )}
            </Card>

            <Card style={across(2)} title={t.review.cardRoute}>
              {way.borderCrossing !== null && !editCrossing && !checkFor(shown, "route.borderCrossing")?.level.match(/error|warning/) ? (
                <View style={styles.choice}>
                  <FieldRow label={FIELDS["route.borderCrossing"][0]} roLabel={FIELDS["route.borderCrossing"][1]} source={tag("route.borderCrossing")}
                    value={chosenCrossing ? `${chosenCrossing[0]} · ${chosenCrossing[1]}${chosenCrossing[2] ? ` (${chosenCrossing[2]})` : ""}` : `Code ${way.borderCrossing}`} />
                  <AppButton label={t.review.change} icon="create-outline" variant="ghost" onPress={() => setEditCrossing(true)} />
                </View>
              ) : (
                <>
                <FieldRow label={FIELDS["route.borderCrossing"][0]} roLabel={FIELDS["route.borderCrossing"][1]} value={way.borderCrossing === null ? "" : String(way.borderCrossing)}
                  check={checkFor(shown, "route.borderCrossing")} options={[...crossings.map(([n, name, side]) => ({ value: String(n), label: side ? `${n} · ${name} (${side})` : `${n} · ${name}` })), ...(unknownCrossing ? [{ value: String(way.borderCrossing), label: `Code ${way.borderCrossing}` }] : [])]}
                  onChange={(v) => { setEditCrossing(false); save("route.borderCrossing", (s) => ({ route: { ...s.route, borderCrossing: Number(v) } })); }} source={tag("route.borderCrossing")} />
                {allCrossings ? null : <AppButton label={t.review.showAllCrossings} icon="list-outline" variant="ghost" onPress={() => setAllCrossings(true)} style={styles.alignStart} />}
                </>
              )}
              {row("route.endAddress", way.endAddress, (v) => save("route.endAddress", (s) => ({ route: { ...s.route, endAddress: v } })), t.review.hintAddress, "route.endAddress")}
            </Card>
          </View>

          <View style={styles.band}>

            <View style={styles.full}>
              <TransportEmailBox shipment={shipment} onSaved={apply} collapsible />
            </View>
          </View>

          {approveError ? <Banner tone="danger" title={t.review.couldNotApprove} message={approveError} /> : null}
          {blockedBy ? <Text style={[styles.status, { color: unsavedCount ? colors.danger : colors.textMuted }]}>{blockedBy}</Text> : null}
          {[...failures.current.values()].some(Boolean) ? <AppButton label={t.review.trySaving} icon="refresh" variant="secondary" onPress={retryAll} style={styles.alignStart} /> : null}
          <AppButton label={t.review.approve} icon="checkmark-done" loading={approving} disabled={!!blockedBy} onPress={() => void approve()} style={styles.alignStart} />
      </View>

      <Modal visible={paperOpen} transparent animationType="fade" onRequestClose={closePaper}>
        <View style={styles.overlay}>
          <Pressable style={styles.outside} onPress={closePaper} focusable={false} accessible={false} />
          <View style={[styles.panel, { width: Math.min(width, PANEL_MAX), backgroundColor: colors.background, borderColor: colors.border }]} accessibilityLabel={t.review.paper}>
            <AppButton label={t.review.hidePaper} icon="close" variant="ghost" onPress={closePaper} style={styles.alignEnd} />
            <ScrollView contentContainerStyle={styles.panelBody}>
              {removed ? <Banner tone="info" message={t.pages.removed} /> : null}
              {/* shortcut: the panel unmounts on close, so the viewer fetches the paper again and starts on its first page; keep it mounted if operators flip back and forth a lot. */}
              <DocumentViewer documents={shipment.documents} focusId={focus.id} focusNonce={focus.n}
                onRemove={canRemovePages(shipment.status) ? async (documentId) => { await removePage(documentId); setRemoved(true); } : undefined} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 1280, alignSelf: "center", gap: spacing.lg },
  band: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg },
  full: { width: "100%" },
  alignEnd: { alignSelf: "flex-end" },
  overlay: { flex: 1, flexDirection: "row" },
  outside: { flex: 1 },
  panel: { height: "100%", borderLeftWidth: 1, padding: spacing.lg, gap: spacing.sm },
  panelBody: { gap: spacing.lg, paddingBottom: spacing.xl },
  status: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  alignStart: { alignSelf: "flex-start" },
  sourceRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  choice: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.sm },
  source: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small },
  link: { textDecorationLine: "underline" },
});
