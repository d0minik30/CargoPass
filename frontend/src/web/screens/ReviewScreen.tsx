/**
 * web/screens/ReviewScreen.tsx
 *
 * What: the operator checks the fields read from the documents, fixes what is red, picks the
 *       plate and the driver, and approves the declaration (spec §5.2 Review).
 * Why:  every problem shows next to its field; Approve stays off until nothing blocks it.
 *       Each edit is saved on blur and the backend's new checks replace the old ones.
 */
import { CommonActions } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { AddDriverForm } from "../components/AddDriverForm";
import { DriverCodeBox } from "../components/DriverCodeBox";
import { CheckSummary } from "../components/CheckSummary";
import { TransportEmailBox } from "../components/TransportEmailBox";
import { BorderPicker } from "../components/BorderPicker";
import { DocumentViewer } from "../components/DocumentViewer";
import { CheckLine, FieldRow, checkFor } from "../components/FieldRow";
import { focusRing } from "../../components/focusRing";
import { GOODS_FIELDS, GoodsLineCard } from "../components/GoodsLineCard";
import { RemovePageButton } from "../components/RemovePageButton";
import { SummaryRows } from "../components/SummaryRows";
import { BORDER_CROSSINGS, crossingLabel } from "../logic/borderCrossings";
import { Screen } from "../../components/Screen";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import type { OperatorStackParamList } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { approveShipment, deleteShipment, getShipment, listDrivers, removeDocument, updateShipment } from "../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, fontWeight, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import { needsUit } from "../logic/inbox";
import { canRemovePages } from "../logic/pages";
import { parseNumber } from "../logic/parseNumber";
import { fieldSourceLine } from "../logic/sources";
import type { Driver, FieldCheck, FieldSource, FieldSourceKey, GoodsLine, Shipment, DriverWithCode } from "../../types";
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
  const [newDriverCode, setNewDriverCode] = useState<DriverWithCode | null>(null); // shown once, until Done
  const [showNotes, setShowNotes] = useState(false);
  const [editing, setEditing] = useState<Record<string, boolean>>({}); // card id → open for editing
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
      // Approved means reviewed: Review leaves the history, so Back from the next screen goes home (Inbox).
      const next = needsUit(approved) ? "Declaration" : "ShipmentDetail";
      navigation.dispatch(CommonActions.reset({ index: 1, routes: [{ name: "Inbox" }, { name: next, params: { shipmentId } }] }));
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

  const { checks, transport, route: way, partner } = shipment;
  // Unsaved changes show on their field like an error check, ahead of the server's checks.
  const shown: FieldCheck[] = [...Object.entries(unsaved).map(([field, message]) => ({ field, level: "error" as const, message })), ...checks];
  // A missing plate or driver blocks Approve, so it is marked on its field even without a check.
  if (!transport.plate?.trim() && !shown.some((c) => c.field === "transport.plate" && c.level !== "ok")) shown.push({ field: "transport.plate", level: "error", message: t.review.addPlate });
  if (!shipment.driverId && !shown.some((c) => c.field === "driverId" && c.level !== "ok")) shown.push({ field: "driverId", level: "error", message: t.review.pickDriver });
  const unsavedCount = Object.keys(unsaved).length;
  const anaf = checks.filter((c) => c.field === "anaf");
  // shortcut: ANAF refusal messages do not block Approve; the backend clears them on the next edit or approve and re-checks.
  const errors = checks.filter((c) => c.level === "error" && c.field !== "anaf").length;
  const blockedBy =
    shipment.status !== "needs_review" ? t.review.onlyReview(t.status[shipment.status])
    : unsavedCount ? t.review.unsaved(unsavedCount)
    : errors ? t.review.fixErrors(errors)
    : !transport.plate?.trim() ? t.review.addPlate
    : !shipment.driverId ? t.review.pickDriver
    : null;

  // Cards of one band sit side by side: up to 3 a row, one column when narrow.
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

  /** The plain text fields: value, how a typed change is saved, a hint and where the value came from. */
  const TEXT: Record<string, { value: string; onChange: (v: string) => void; hint?: string; from?: FieldSourceKey }> = {
    "partner.name": { value: partner.name ?? "", onChange: setPartner("name"), from: "partner" },
    "partner.country": { value: partner.country ?? "", onChange: setPartner("country", true), hint: t.review.hintCountry },
    "partner.taxId": { value: partner.taxId ?? "", onChange: setPartner("taxId") },
    "transport.plate": { value: transport.plate ?? "", onChange: setTransport("plate"), hint: t.review.hintPlate, from: "transport.plate" },
    "transport.trailerPlate": { value: transport.trailerPlate ?? "", onChange: setTransport("trailerPlate", true), hint: t.review.hintTrailer, from: "transport.trailerPlate" },
    "transport.carrierName": { value: transport.carrierName ?? "", onChange: setTransport("carrierName"), from: "transport.carrier" },
    "transport.carrierCountry": { value: transport.carrierCountry ?? "", onChange: setTransport("carrierCountry", true), hint: t.review.hintCountry },
    "transport.carrierCode": { value: transport.carrierCode ?? "", onChange: setTransport("carrierCode"), hint: t.review.hintCarrierCode },
    "transport.date": { value: transport.date ?? "", onChange: setTransport("date"), hint: "YYYY-MM-DD", from: "transport.date" },
    "route.endAddress": { value: way.endAddress, onChange: (v) => save("route.endAddress", (s) => ({ route: { ...s.route, endAddress: v } })), hint: t.review.hintAddress, from: "route.endAddress" },
  };

  const driverEditor = (
    <View key="driverId" style={styles.gapSm}>
      <FieldRow label={t.review.driver} value={shipment.driverId ?? ""} check={checkFor(shown, "driverId")} source={tag("driverId")} options={(drivers ?? []).map((d) => ({ value: d.id, label: d.name }))}
        onChange={(id) => save("driverId", () => ({ driverId: id }))}
        hint={driversError ? t.review.driversError(driversError) : drivers === null ? t.review.loadingDrivers : drivers.length ? undefined : t.drivers.none} />
      {addingDriver ? (
        <AddDriverForm onCancel={() => setAddingDriver(false)} onAdded={(d) => {
          setAddingDriver(false);
          setNewDriverCode(d);
          setDrivers((all) => [...(all ?? []), d]);
          listDrivers().then(setDrivers).catch(() => undefined); // the added one is already listed
          save("driverId", () => ({ driverId: d.id }));
        }} />
      ) : (
        <AppButton label={t.drivers.add} icon="person-add-outline" variant="ghost" onPress={() => setAddingDriver(true)} style={styles.alignStart} />
      )}
      {newDriverCode ? <DriverCodeBox name={newDriverCode.name} code={newDriverCode.code} onDone={() => setNewDriverCode(null)} /> : null}
    </View>
  );

  /** The input for one check field id, or null when the field has no input of its own (notes on all goods, documents). */
  const editor = (field: string): React.ReactNode => {
    const text = TEXT[field];
    if (text) {
      return <FieldRow key={field} label={FIELDS[field][0]} roLabel={FIELDS[field][1]} value={text.value} check={checkFor(shown, field)} onChange={text.onChange} hint={text.hint} source={text.from ? tag(text.from) : undefined} />;
    }
    const goods = /^goods\.(\d+)\.(\w+)$/.exec(field);
    if (goods) {
      const index = Number(goods[1]);
      const f = GOODS_FIELDS.find((x) => x.key === goods[2]);
      const line = shipment.goods[index];
      if (!f || !line) return null;
      return <FieldRow key={field} label={t.review.goodsLine(index + 1, f.label)} roLabel={lang === "ro" ? labelOf(field, t, lang) ?? f.ro : f.ro} value={line[f.key] === null ? "" : String(line[f.key])}
        check={checkFor(shown, field)} onChange={(v) => setGoods(index)(f.key, v)} hint={f.hint ? t.fields.unitHint : undefined} />;
    }
    if (field === "route.borderCrossing") {
      return <BorderPicker key={field} label={labelOf(field, t, lang) ?? FIELDS[field][0]} value={way.borderCrossing} check={checkFor(shown, field)}
        source={tag("route.borderCrossing")} onChange={(n) => save(field, (s) => ({ route: { ...s.route, borderCrossing: n } }))} />;
    }
    if (field === "driverId") return driverEditor;
    return null;
  };

  // The fix list: one input per field with an error or a warning (errors first), then the notes that
  // have no single field.
  const problems = shown.filter((c) => c.level !== "ok" && c.field !== "anaf");
  const rank = (c: FieldCheck) => (c.level === "error" ? 0 : 1);
  const fixFields = [...new Set(problems.filter((c) => editor(c.field) !== null).sort((a, b) => rank(a) - rank(b)).map((c) => c.field))];
  const fixNotes = problems.filter((c) => editor(c.field) === null).sort((a, b) => rank(a) - rank(b));
  const fixCount = fixFields.length + fixNotes.length;
  const levelOf = (field: string) => problems.filter((c) => c.field === field).map((c) => c.level).sort()[0] as FieldCheck["level"] | undefined;
  const okGoodsNotes = checks.filter((c) => c.field === "goods" && c.level === "ok");

  const short = (field: string) => FIELDS[field][lang === "ro" ? 1 : 0];
  const summary = (fields: string[]) => fields.map((field) => ({ label: short(field), value: TEXT[field].value, level: levelOf(field) }));
  const crossing = BORDER_CROSSINGS.find(([code]) => code === way.borderCrossing);
  const driverName = drivers?.find((d) => d.id === shipment.driverId)?.name ?? null;
  const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

  /** A card that shows its fields short until the operator presses Edit. */
  const section = (id: string, title: string, style: ViewStyle | undefined, brief: React.ReactNode, full: React.ReactNode) => {
    const open = !!editing[id];
    return (
      <Card style={style}>
        <View style={styles.cardHead}>
          <Text accessibilityRole="header" style={[styles.cardTitle, { color: colors.textMuted }]}>{title}</Text>
          <AppButton label={open ? t.review.doneEditing : t.review.edit} icon={open ? "checkmark" : "create-outline"} variant="ghost"
            onPress={() => setEditing((all) => ({ ...all, [id]: !open }))} />
        </View>
        {open ? full : brief}
      </Card>
    );
  };

  return (
    <Screen scroll>
      <View style={styles.page} onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}>
          {anaf.map((c, i) => <Banner key={i} tone="danger" title={t.common.anafRefused} message={c.message} />)}
          {loadError ? <Banner tone="warning" title={t.common.couldNotRefresh} message={loadError} /> : null}

          <CheckSummary shipment={shipment}>
            {approveError ? <Banner tone="danger" title={t.review.couldNotApprove} message={approveError} /> : null}
            <View style={styles.approveRow}>
              <AppButton label={t.review.approve} icon="checkmark-done" loading={approving} disabled={!!blockedBy} onPress={() => void approve()} />
              <Text style={[styles.status, styles.flex, { color: unsavedCount ? colors.danger : blockedBy ? colors.textMuted : colors.success }]} accessibilityLiveRegion="polite">
                {saveState === "saving" ? t.review.saving : blockedBy ?? t.review.allGood}
              </Text>
            </View>
            {[...failures.current.values()].some(Boolean) ? <AppButton label={t.review.trySaving} icon="refresh" variant="secondary" onPress={retryAll} style={styles.alignStart} /> : null}
          </CheckSummary>

          {fixCount ? (
            <View style={[styles.fix, { backgroundColor: colors.surface, borderColor: colors.border, borderLeftColor: fixFields.some((f) => levelOf(f) === "error") ? colors.danger : colors.warning }]}>
              <Text accessibilityRole="header" style={[styles.cardTitle, { color: colors.text }]}>{t.review.fixHere(fixCount)}</Text>
              <View style={styles.band}>
                {fixFields.map((field) => <View key={field} style={styles.fixCell}>{editor(field)}</View>)}
              </View>
              {fixNotes.length ? (
                <View style={styles.gapSm}>
                  {fixNotes.some((c) => c.field === "goods") ? tag("goods") : null}
                  {fixNotes.map((c, i) => <CheckLine key={i} check={c} label={c.field === "goods" ? null : labelOf(c.field, t, lang)} />)}
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.band}>
            {section("partner", t.review.cardPartner, across(3),
              <SummaryRows rows={summary(["partner.name", "partner.country", "partner.taxId"])} />,
              <>{["partner.name", "partner.country", "partner.taxId"].map(editor)}</>)}
            {section("transport", t.review.cardTransport, across(3),
              <SummaryRows rows={[...summary(["transport.plate", "transport.trailerPlate", "transport.carrierName", "transport.carrierCountry", "transport.carrierCode", "transport.date"]),
                { label: t.review.driver, value: driverName, level: levelOf("driverId") }]} />,
              <>{["transport.plate", "transport.trailerPlate", "transport.carrierName", "transport.carrierCountry", "transport.carrierCode", "transport.date"].map(editor)}{driverEditor}</>)}
            {section("route", t.review.cardRoute, across(3),
              <SummaryRows rows={[{ label: short("route.borderCrossing"), value: crossing ? crossingLabel(crossing) : way.borderCrossing === null ? null : String(way.borderCrossing), level: levelOf("route.borderCrossing") },
                ...summary(["route.endAddress"])]} />,
              <>{editor("route.borderCrossing")}{editor("route.endAddress")}</>)}
          </View>

          {section("goods", t.review.cardGoods, undefined,
            shipment.goods.length ? (
              <View style={styles.gapSm}>
                {shipment.goods.map((g, i) => {
                  const level = problems.filter((c) => c.field.startsWith(`goods.${i}.`)).map((c) => c.level).sort()[0];
                  return (
                    <View key={i} style={styles.goodsRow}>
                      <View style={styles.valueRow}>
                        {level ? <Ionicons name={level === "error" ? "close-circle" : "warning"} size={iconSize.sm} color={level === "error" ? colors.danger : colors.warning} accessibilityLabel={t.fields[level === "error" ? "error" : "warning"]} /> : null}
                        <Text style={[styles.goodsName, { color: colors.text }]}>{`${i + 1}. ${dash(g.description)}`}</Text>
                      </View>
                      <Text style={[styles.source, { color: colors.textMuted }]}>
                        {t.review.goodsShort(dash(g.ncCode), [g.quantity, g.unit].filter((v) => v !== null).join(" ") || "—", dash(g.netKg), dash(g.grossKg), dash(g.valueLei))}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : <Text style={[styles.status, { color: colors.textMuted }]}>{t.fields.notSet}</Text>,
            <>
              <View style={styles.band}>
                {shipment.goods.map((line, index) => (
                  <GoodsLineCard key={index} line={line} index={index} checks={shown} onChange={setGoods(index)} rateDate={invoiceDate} style={styles.goodsCell} />
                ))}
              </View>
              <AppButton label={t.review.addGoods} icon="add" variant="secondary" style={styles.alignStart}
                onPress={() => save("goods.add", (s) => ({ goods: [...s.goods, { description: "", ncCode: null, quantity: null, unit: null, netKg: null, grossKg: null, valueLei: null }] }))} />
              {okGoodsNotes.length ? (
                <AppButton label={t.review.notes(okGoodsNotes.length)} icon={showNotes ? "chevron-up" : "chevron-down"} variant="ghost" onPress={() => setShowNotes((v) => !v)} style={styles.alignStart} />
              ) : null}
              {showNotes ? okGoodsNotes.map((c, i) => <CheckLine key={`ok${i}`} check={c} />) : null}
            </>)}

          {section("documents", t.review.cardDocuments, undefined,
            <View style={styles.gapXs}>
              {shipment.documents.map((d) => (
                <Text key={d.id} style={[styles.status, { color: colors.text }]}>
                  {[t.doc[d.kind], d.number && t.review.docNo(d.number), d.date].filter(Boolean).join(" · ")}
                </Text>
              ))}
            </View>,
            <>
              {shipment.documents.map((d) => (
                <Text key={d.id} style={[styles.status, { color: colors.text }]}>
                  {[t.doc[d.kind], d.number && t.review.docNo(d.number), d.date].filter(Boolean).join(" · ")}
                </Text>
              ))}
              <AppButton label={t.review.addDocuments} icon="document-attach-outline" variant="secondary" style={styles.alignStart} onPress={() => navigation.replace("Capture", { shipmentId })} />
              <TransportEmailBox shipment={shipment} onSaved={apply} collapsible />
            </>)}

          {canRemovePages(shipment.status) ? (
            <RemovePageButton label={t.review.removeShipment} confirmText={t.review.removeShipmentConfirm} confirmLabel={t.review.removeShipmentYes} errorTitle={t.review.couldNotRemove}
              onRemove={async () => { await deleteShipment(shipmentId); navigation.navigate("Inbox"); }} />
          ) : null}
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
  gapXs: { gap: spacing.xs },
  fixCell: { flexGrow: 1, flexBasis: 280 },
  goodsCell: { flexGrow: 1, flexBasis: 320 },
  goodsRow: { gap: 2 },
  valueRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  goodsName: { flexShrink: 1, fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  gapSm: { gap: spacing.sm },
  flex: { flex: 1, minWidth: 200 },
  approveRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.md },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  cardTitle: { fontSize: fontSize.small, fontWeight: fontWeight.bold, letterSpacing: 0.8, textTransform: "uppercase" },
  fix: { borderRadius: radius.lg, borderWidth: 1, borderLeftWidth: 4, padding: spacing.lg, gap: spacing.md },
  status: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  alignStart: { alignSelf: "flex-start" },
  sourceRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  source: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.small },
  link: { textDecorationLine: "underline" },
});
