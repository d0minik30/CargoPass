/**
 * web/screens/InboxScreen.tsx
 *
 * What: the operator's home. "Needs you": one card per decision (spec §5.3).
 *       "Running": shipments on the road, not needing a UIT, and closed.
 * Why:  the operator only looks at what needs a decision; the rest runs on its own.
 */
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { focusRing } from "../../components/focusRing";
import { Screen } from "../../components/Screen";
import { Banner, EmptyView, ErrorView, LoadingView } from "../../components/StateViews";
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { OperatorStackParamList } from "../../navigation/types";
import { COLUMNS, deriveInbox, type ColumnId, inboxColumns, needsUit, timeTag, type InboxCard, type InboxKind } from "../logic/inbox";
import { errorMessage } from "../../services/apiClient";
import { approveAll, createShipment, deleteShipment, listDrivers, listShipments, submitShipment } from "../services/shipments";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { buttonText, MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing, type Palette } from "../../theme/tokens";
import type { Driver, Shipment } from "../../types";
import { uitValidity } from "../../utils/uitValidity";
import { useWebStrings } from "../i18n/useWebStrings";
import { HomeButton } from "../components/HomeButton";
import type { WebStrings } from "../i18n/strings";
import { RemovePageButton } from "../components/RemovePageButton";
import { LanguageSwitch, useLang } from "../../i18n/LanguageContext";

type Props = NativeStackScreenProps<OperatorStackParamList, "Inbox">;
type Tab = "needs" | "running";

const WIDE = 1024;

const KIND: Record<InboxKind, { icon: keyof typeof Ionicons.glyphMap; tone: "danger" | "sign" | "success" }> = {
  papers: { icon: "camera", tone: "sign" },
  fix: { icon: "close-circle", tone: "sign" },
  check: { icon: "warning", tone: "sign" },
  clean: { icon: "checkmark-done-circle", tone: "success" },
  expiring: { icon: "time", tone: "danger" },
  delivered: { icon: "cube", tone: "success" },
  truck: { icon: "swap-horizontal", tone: "sign" },
};

// Calm Workspace: categories in the soft blue (accent), red and green only as soft status tints.
const toneColours = (c: Palette, tone: "danger" | "sign" | "success") =>
  ({
    danger: { bg: c.dangerSoft, fg: c.danger },
    sign: { bg: c.accent, fg: c.onAccent },
    success: { bg: c.successSoft, fg: c.success },
  })[tone];

// Column headers are categories: all the same soft blue.
const columnColours = (c: Palette, _id: ColumnId) => toneColours(c, "sign");

// shortcut: there is no delivery company field yet; "whom" is the town of the end address (real seed data).
const town = (s: Shipment) => s.route.endAddress.split(",").pop()!.trim();
const whoToWhom = (s: Shipment, newShipment: string) => {
  const who = s.partner.name ?? newShipment;
  return town(s) ? `${who} → ${town(s)}` : who;
};

function tagLabel(card: InboxCard, first: Shipment | undefined, t: WebStrings["inbox"]["tag"]): string {
  switch (card.kind) {
    case "papers": return t.papers;
    // shortcut: the number of problems is counted from the reason line, which joins them with " · ".
    case "fix": return t.fix(card.reason.split(" · ").length);
    case "check": return t.check;
    case "clean": return t.clean(card.shipmentIds.length);
    case "expiring":
      return first?.uitStartDate && first.uitValidityDays && uitValidity(first.uitStartDate, first.uitValidityDays).expired ? t.expired : t.oneDay;
    case "delivered": return t.delivered;
    case "truck": return t.truck;
  }
}

export function InboxScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const t = useWebStrings();
  // RO | EN in the header, on the right, in line with the "Inbox" title.
  useLayoutEffect(() => {
    navigation.setOptions({ headerRight: () => <LanguageSwitch /> });
  }, [navigation]);
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const [shipments, setShipments] = useState<Shipment[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("needs");
  // On the Inbox itself, "Home" brings back the "Needs you" tab.
  useLayoutEffect(() => {
    navigation.setOptions({ headerLeft: () => <HomeButton onPress={() => setTab("needs")} /> });
  }, [navigation]);
  const [openColumns, setOpenColumns] = useState<ColumnId[]>(COLUMNS.map((c) => c.id)); // open by default; each header folds its list
  const toggleColumn = (id: ColumnId) => setOpenColumns((all) => (all.includes(id) ? all.filter((c) => c !== id) : [...all, id]));
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<{ ids: string[]; message: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setShipments(await listShipments());
      setLoadError(null);
    } catch (caught) {
      setLoadError(errorMessage(caught));
    }
  }, []);

  usePoll(load);

  const [drivers, setDrivers] = useState<Driver[]>([]);
  useEffect(() => void listDrivers().then(setDrivers).catch(() => {}), []); // names are a nicety: the card still shows the plate

  const inbox = useMemo(
    () => (shipments ? deriveInbox(shipments, new Date(), (id) => drivers.find((d) => d.id === id)?.name, t.cards) : null),
    [shipments, drivers, t],
  );
  const byId = useMemo(() => new Map((shipments ?? []).map((s) => [s.id, s])), [shipments]);

  /** Approves the clean ones, then sends every approved one. Retrying also sends ones a failed run left approved. */
  const approveAndSend = async (ids: string[]) => {
    if (sending) return;
    setSending(true);
    setSendError(null);
    try {
      await approveAll(ids);
      const ready = (await listShipments()).filter((s) => ids.includes(s.id) && s.status === "ready" && needsUit(s)); // no-UIT loads stay ready for the driver
      await Promise.all(ready.map((s) => submitShipment(s.id)));
    } catch (caught) {
      setSendError({ ids, message: errorMessage(caught) });
    } finally {
      setSending(false);
      await load();
    }
  };

  const newShipment = async () => {
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const s = await createShipment();
      navigation.navigate("Capture", { shipmentId: s.id, fresh: true });
    } catch (caught) {
      setCreateError(errorMessage(caught));
    } finally {
      setCreating(false);
    }
  };

  const open = (card: InboxCard) => {
    const id = card.shipmentIds[0];
    if (card.kind === "clean") void approveAndSend(card.shipmentIds);
    else if (card.kind === "papers") navigation.navigate("Capture", { shipmentId: id });
    else if (card.kind === "fix" || card.kind === "check") navigation.navigate("Review", { shipmentId: id });
    else navigation.navigate("ShipmentDetail", { shipmentId: id });
  };

  if (loadError && !inbox) return <ErrorView message={loadError} onRetry={() => void load()} />;
  if (!inbox) return <LoadingView label={t.inbox.loading} />;

  const { needsYou, running } = inbox;
  const runningCount = running.onTheRoad.length + running.notNeeded.length + running.closed.length + running.drafts.length;
  const columns = inboxColumns(needsYou);

  return (
    <Screen scroll>
      <View style={styles.page}>
        <View style={[styles.header, !wide && styles.headerNarrow]}>
          <View style={styles.tabs} accessibilityRole="tablist">
            <TabButton label={t.inbox.needsYou(needsYou.length)} active={tab === "needs"} onPress={() => setTab("needs")} />
            <TabButton label={t.inbox.running(runningCount)} active={tab === "running"} onPress={() => setTab("running")} />
          </View>
          <AppButton label={t.inbox.newShipment} icon="add" loading={creating} onPress={() => void newShipment()} />
        </View>

        <View style={[styles.stats, !wide && styles.statsNarrow]}>
          <StatTile icon="alert-circle-outline" label={t.inbox.stat.needs} value={needsYou.length} onPress={() => setTab("needs")} />
          <StatTile icon="navigate-outline" label={t.inbox.stat.road} value={running.onTheRoad.length} onPress={() => setTab("running")} />
          <StatTile icon="car-outline" label={t.inbox.stat.noUit} value={running.notNeeded.length} onPress={() => setTab("running")} />
          <StatTile icon="checkmark-done-outline" label={t.inbox.stat.closed} value={running.closed.length} onPress={() => setTab("running")} />
          <StatTile icon="document-outline" label={t.inbox.stat.drafts} value={running.drafts.length} onPress={() => setTab("running")} />
        </View>

        {createError ? <Banner tone="danger" title={t.inbox.couldNotStart} message={createError} /> : null}
        {loadError ? <Banner tone="warning" title={t.common.couldNotRefresh} message={loadError} /> : null}

        {tab === "needs" ? (
          <>
            {sendError ? (
              <View style={styles.gap}>
                <Banner tone="danger" title={t.inbox.notSent} message={sendError.message} />
                <AppButton label={t.inbox.sendAgain} icon="refresh" variant="secondary" loading={sending} onPress={() => void approveAndSend(sendError.ids)} style={styles.alignStart} />
              </View>
            ) : null}
            {needsYou.length === 0 ? (
              <EmptyView icon="checkmark-done-outline" title={t.inbox.nothingTitle} hint={t.inbox.nothingHint} />
            ) : (
              <View style={[styles.row, wide && styles.rowWide]}>
                {COLUMNS.map(({ id }) => {
                  const { bg, fg } = columnColours(colors, id);
                  return (
                  <View key={id} style={[styles.column, wide && styles.cell]}>
                    <Pressable onPress={() => toggleColumn(id)} accessibilityRole="button" accessibilityState={{ expanded: openColumns.includes(id) }} accessibilityLabel={`${t.inbox.column[id]} ${columns[id].length}`}
                      style={(state) => [styles.columnButton, { backgroundColor: bg, borderColor: bg }, focusRing(state, colors.text)]}>
                      <Text style={[styles.tabLabel, { color: fg }]}>{t.inbox.column[id]} {columns[id].length}</Text>
                      <Ionicons name={openColumns.includes(id) ? "chevron-up" : "chevron-down"} size={iconSize.sm} color={fg} />
                    </Pressable>
                    <Text style={[styles.hint, { color: colors.textMuted }]}>{t.inbox.columnHint[id]}</Text>
                    {openColumns.includes(id) && columns[id].length === 0 ? (
                      <View style={[styles.emptyColumn, { borderColor: colors.border }]}>
                        <Ionicons name="checkmark-circle-outline" size={iconSize.md} color={colors.textMuted} />
                        <Text style={[styles.reason, { color: colors.textMuted }]}>{t.inbox.nothingHere}</Text>
                      </View>
                    ) : null}
                    {(openColumns.includes(id) ? columns[id] : []).map((card) => (
                      <InboxCardView key={card.kind + card.shipmentIds.join()} card={card} shipments={card.shipmentIds.map((sid) => byId.get(sid)).filter((s): s is Shipment => !!s)} busy={card.kind === "clean" && sending} onPress={() => open(card)} />
                    ))}
                  </View>
                  );
                })}
              </View>
            )}
          </>
        ) : runningCount === 0 ? (
          <EmptyView icon="car-outline" title={t.inbox.nothingRunningTitle} hint={t.inbox.nothingRunningHint} />
        ) : (
          <>
            <Section title={t.inbox.onTheRoad(running.onTheRoad.length)} items={running.onTheRoad} wide={wide} onOpen={(id) => navigation.navigate("ShipmentDetail", { shipmentId: id })}
              extra={(s) => (s.uitStartDate && s.uitValidityDays ? <UitCountdown startDate={s.uitStartDate} validityDays={s.uitValidityDays} /> : null)} />
            <Section title={t.inbox.notNeeded(running.notNeeded.length)} items={running.notNeeded} wide={wide} noUitBadge onOpen={(id) => navigation.navigate("ShipmentDetail", { shipmentId: id })}
              extra={(s) => (
                <View>
                  <Text style={[styles.reason, { color: colors.textMuted }]}>{s.declarationNeeded?.reason}</Text>
                  {s.status === "ready" || s.status === "delivered" ? (
                    <Text style={[styles.reason, { color: colors.text }]}>{s.status === "ready" ? t.common.withTheDriver : t.inbox.deliveredConfirmIt}</Text>
                  ) : null}
                </View>
              )} />
            <Section title={t.inbox.closed(running.closed.length)} items={running.closed} wide={wide} onOpen={(id) => navigation.navigate("ShipmentDetail", { shipmentId: id })} />
            {/* Drafts the office started and left: open Capture to finish them. */}
            <Section title={t.inbox.drafts(running.drafts.length)} items={running.drafts} wide={wide} onOpen={(id) => navigation.navigate("Capture", { shipmentId: id })}
              extra={(s) => <RemovePageButton key={s.id} label={t.inbox.deleteDraft} confirmText={t.inbox.deleteDraftConfirm} confirmLabel={t.inbox.deleteDraftYes} errorTitle={t.inbox.couldNotDelete} onRemove={async () => { await deleteShipment(s.id); await load(); }} />} />
          </>
        )}
      </View>
    </Screen>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={(state) => [styles.tab, active ? { backgroundColor: colors.accent, borderColor: colors.accent } : { backgroundColor: colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}
    >
      <Text style={[styles.tabLabel, { color: active ? colors.onAccent : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function StatTile({ icon, label, value, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: number; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${value}`}
      style={(state) => [styles.stat, { backgroundColor: state.pressed ? colors.primarySoft : colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}>
      <View style={styles.inline}>
        <Ionicons name={icon} size={iconSize.sm} color={colors.textMuted} />
        <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{label}</Text>
      </View>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
    </Pressable>
  );
}

function InboxCardView({ card, shipments, busy, onPress }: { card: InboxCard; shipments: Shipment[]; busy: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const lang = useLang();
  const { icon, tone } = KIND[card.kind];
  const action = t.inbox.action[card.kind];
  const { bg, fg } = toneColours(colors, tone);
  const label = tagLabel(card, shipments[0], t.inbox.tag);
  // A driver's draft has no supplier yet, so its card names the driver and the plate instead.
  const heading = card.kind === "clean" || card.kind === "papers" || !shipments[0] ? card.title : whoToWhom(shipments[0], t.cards.newShipment);
  return (
    <Card>
      <View style={styles.inline}>
        <View style={[styles.tag, { backgroundColor: bg }]} accessibilityRole="text" accessibilityLabel={label}>
          <Ionicons name={icon} size={iconSize.sm} color={fg} />
          <Text style={[styles.tagLabel, { color: fg }]}>{label}</Text>
        </View>
        <Text style={[styles.time, { color: colors.textMuted }]}>{timeTag(card.at, new Date(), lang)}</Text>
      </View>
      <Text style={[styles.heading, { color: colors.text }]}>{heading}</Text>
      {card.kind === "clean" ? <Text style={[styles.reason, { color: colors.textMuted }]}>{shipments.map((s) => whoToWhom(s, t.cards.newShipment)).join(" · ")}</Text> : null}
      <Text style={[styles.reason, { color: colors.textMuted }]}>{card.reason}</Text>
      <AppButton label={action} variant={card.kind === "clean" ? "primary" : "secondary"} loading={busy} onPress={onPress} style={styles.alignStart} accessibilityHint={card.kind === "clean" ? t.inbox.approveAllHint : undefined} />
    </Card>
  );
}

function Section({ title, items, wide, onOpen, extra, noUitBadge }: { title: string; items: Shipment[]; wide: boolean; onOpen: (id: string) => void; extra?: (s: Shipment) => React.ReactNode; noUitBadge?: boolean }) {
  const { colors } = useTheme();
  const t = useWebStrings();
  if (items.length === 0) return null;
  return (
    <View style={styles.gap}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text>
      {items.map((s) => (
        <Pressable
          key={s.id}
          onPress={() => onOpen(s.id)}
          accessibilityRole="button"
          accessibilityLabel={t.inbox.openShipmentOf(whoToWhom(s, t.cards.newShipment))}
          style={(state) => [styles.runRow, wide && styles.runRowWide, { backgroundColor: state.pressed ? colors.primarySoft : colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}
        >
          <View style={[styles.runMain, styles.gapSm]}>
            <Text style={[styles.heading, { color: colors.text }]}>{whoToWhom(s, t.cards.newShipment)}</Text>
            <View style={styles.inline}>
              <StatusBadge status={noUitBadge && s.status === "ready" ? "noUit" : s.status} />
              {s.transport.plate ? <Text style={[styles.plate, { color: colors.text, borderColor: colors.border }]}>{s.transport.plate}</Text> : null}
            </View>
          </View>
          {extra ? <View style={wide ? styles.runExtra : undefined}>{extra(s)}</View> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 1280, alignSelf: "center", gap: spacing.lg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  headerNarrow: { flexDirection: "column", alignItems: "stretch" },
  tabs: { flexDirection: "row", gap: spacing.sm },
  tab: { minHeight: MIN_TOUCH_SIZE, paddingHorizontal: spacing.lg, borderRadius: radius.md, borderWidth: 1, justifyContent: "center" },
  tabLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body + 2, ...buttonText },
  row: { gap: spacing.lg },
  rowWide: { flexDirection: "row" },
  cell: { flex: 1 },
  column: { gap: spacing.md },
  columnButton: { minHeight: MIN_TOUCH_SIZE, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.md, borderWidth: 1 },
  stats: { flexDirection: "row", gap: spacing.lg },
  statsNarrow: { flexWrap: "wrap" },
  stat: { flex: 1, minWidth: 150, minHeight: MIN_TOUCH_SIZE, borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  statValue: { fontFamily: fontFamily.semibold, fontSize: fontSize.title * 1.6, lineHeight: lineHeight.title * 1.6 },
  hint: { fontFamily: fontFamily.regular, fontSize: fontSize.small, lineHeight: lineHeight.body },
  emptyColumn: { minHeight: 160, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.lg, alignItems: "center", justifyContent: "center", gap: spacing.sm, padding: spacing.lg },
  time: { fontFamily: fontFamily.mono, fontSize: fontSize.small },
  tag: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm },
  tagLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.small + 1, letterSpacing: 0.6, textTransform: "uppercase" },
  heading: { fontFamily: fontFamily.semibold, fontSize: fontSize.title, lineHeight: lineHeight.title },
  reason: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  alignStart: { alignSelf: "flex-start" },
  gap: { gap: spacing.md },
  gapSm: { gap: spacing.sm },
  sectionTitle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body, letterSpacing: 0.8, textTransform: "uppercase" },
  runRow: { minHeight: MIN_TOUCH_SIZE, borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  runRowWide: { flexDirection: "row", alignItems: "center" },
  runMain: { flex: 1 },
  runExtra: { width: 320 },
  inline: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  plate: { fontFamily: fontFamily.mono, fontSize: fontSize.body, letterSpacing: 0, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
});
