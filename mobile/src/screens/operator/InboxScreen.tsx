/**
 * screens/operator/InboxScreen.tsx
 *
 * What: the operator's home. "Needs you": one card per decision (spec §5.3).
 *       "Running": shipments on the road, not needing a UIT, and closed.
 * Why:  the operator only looks at what needs a decision; the rest runs on its own.
 */
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { focusRing } from "../../components/focusRing";
import { Screen } from "../../components/Screen";
import { Banner, EmptyView, ErrorView, LoadingView } from "../../components/StateViews";
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { OperatorStackParamList } from "../../navigation/types";
import { deriveInbox, needsUit, type InboxCard, type InboxKind } from "../../operator/inbox";
import { errorMessage } from "../../services/apiClient";
import { approveAll, createShipment, listDrivers, listShipments, submitShipment } from "../../services/shipments";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, radius, spacing, type Palette } from "../../theme/tokens";
import type { Driver, Shipment } from "../../types";
import { uitValidity } from "../../utils/uitValidity";

type Props = NativeStackScreenProps<OperatorStackParamList, "Inbox">;
type Tab = "needs" | "running";

const WIDE = 1024;

const KIND: Record<InboxKind, { icon: keyof typeof Ionicons.glyphMap; tone: "danger" | "sign" | "success"; action: string }> = {
  papers: { icon: "camera", tone: "sign", action: "Open papers" },
  fix: { icon: "close-circle", tone: "danger", action: "Review shipment" },
  check: { icon: "warning", tone: "sign", action: "Review shipment" },
  clean: { icon: "checkmark-done-circle", tone: "success", action: "Approve all" },
  expiring: { icon: "time", tone: "danger", action: "Open shipment" },
  delivered: { icon: "cube", tone: "success", action: "Confirm delivery" },
  truck: { icon: "swap-horizontal", tone: "sign", action: "Approve vehicle change" },
};

// Red and black/yellow are solid like road signs; green stays soft because it asks for the least.
const toneColours = (c: Palette, tone: "danger" | "sign" | "success") =>
  ({
    danger: { bg: c.danger, fg: c.onDanger },
    sign: { bg: c.accent, fg: c.onAccent },
    success: { bg: c.successSoft, fg: c.success },
  })[tone];

// shortcut: there is no delivery company field yet; "whom" is the town of the end address (real seed data).
const town = (s: Shipment) => s.route.endAddress.split(",").pop()!.trim();
const whoToWhom = (s: Shipment) => {
  const who = s.partner.name ?? "New shipment";
  return town(s) ? `${who} → ${town(s)}` : who;
};

function tagLabel(card: InboxCard, first: Shipment | undefined): string {
  switch (card.kind) {
    case "papers": return "Papers";
    // shortcut: the number of problems is counted from the reason line, which joins them with " · ".
    case "fix": return `Fix ${card.reason.split(" · ").length}`;
    case "check": return "Check";
    case "clean": return `Clean ${card.shipmentIds.length}`;
    case "expiring":
      return first?.uitStartDate && first.uitValidityDays && uitValidity(first.uitStartDate, first.uitValidityDays).expired ? "Expired" : "1 day";
    case "delivered": return "Delivered";
    case "truck": return "Truck";
  }
}

export function InboxScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const [shipments, setShipments] = useState<Shipment[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("needs");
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
    () => (shipments ? deriveInbox(shipments, new Date(), (id) => drivers.find((d) => d.id === id)?.name) : null),
    [shipments, drivers],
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
      navigation.navigate("Capture", { shipmentId: s.id });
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
  if (!inbox) return <LoadingView label="Loading shipments..." />;

  const { needsYou, running } = inbox;
  const runningCount = running.onTheRoad.length + running.notNeeded.length + running.closed.length + running.drafts.length;
  const columns = wide ? 2 : 1;
  const rows: InboxCard[][] = [];
  for (let i = 0; i < needsYou.length; i += columns) rows.push(needsYou.slice(i, i + columns));

  return (
    <Screen scroll>
      <View style={styles.page}>
        <View style={[styles.header, !wide && styles.headerNarrow]}>
          <View style={styles.tabs} accessibilityRole="tablist">
            <TabButton label={`Needs you ${needsYou.length}`} active={tab === "needs"} onPress={() => setTab("needs")} />
            <TabButton label={`Running ${runningCount}`} active={tab === "running"} onPress={() => setTab("running")} />
          </View>
          <AppButton label="New shipment" icon="add" loading={creating} onPress={() => void newShipment()} />
        </View>

        {createError ? <Banner tone="danger" title="Could not start a shipment" message={createError} /> : null}
        {loadError ? <Banner tone="warning" title="Could not refresh" message={loadError} /> : null}

        {tab === "needs" ? (
          <>
            {sendError ? (
              <View style={styles.gap}>
                <Banner tone="danger" title="Some shipments were not sent" message={sendError.message} />
                <AppButton label="Send them again" icon="refresh" variant="secondary" loading={sending} onPress={() => void approveAndSend(sendError.ids)} style={styles.alignStart} />
              </View>
            ) : null}
            {needsYou.length === 0 ? (
              <EmptyView icon="checkmark-done-outline" title="Nothing needs you" hint="New shipments and driver updates show up here." />
            ) : (
              rows.map((row) => (
                <View key={row.map((c) => c.kind + c.shipmentIds.join()).join()} style={[styles.row, wide && styles.rowWide]}>
                  {row.map((card) => (
                    <InboxCardView key={card.kind + card.shipmentIds.join()} card={card} shipments={card.shipmentIds.map((id) => byId.get(id)).filter((s): s is Shipment => !!s)} busy={card.kind === "clean" && sending} onPress={() => open(card)} />
                  ))}
                  {row.length < columns ? <View style={styles.cell} /> : null}
                </View>
              ))
            )}
          </>
        ) : runningCount === 0 ? (
          <EmptyView icon="car-outline" title="Nothing running" hint="Declared shipments show up here while they are on the road." />
        ) : (
          <>
            <Section title={`On the road ${running.onTheRoad.length}`} items={running.onTheRoad} wide={wide} onOpen={(id) => navigation.navigate("ShipmentDetail", { shipmentId: id })}
              extra={(s) => (s.uitStartDate && s.uitValidityDays ? <UitCountdown startDate={s.uitStartDate} validityDays={s.uitValidityDays} /> : null)} />
            <Section title={`No UIT needed ${running.notNeeded.length}`} items={running.notNeeded} wide={wide} hideReadyBadge onOpen={(id) => navigation.navigate("ShipmentDetail", { shipmentId: id })}
              extra={(s) => (
                <View>
                  <Text style={[styles.reason, { color: colors.textMuted }]}>{s.declarationNeeded?.reason}</Text>
                  {s.status === "ready" || s.status === "delivered" ? (
                    <Text style={[styles.reason, { color: colors.text }]}>{s.status === "ready" ? "With the driver" : "Delivered, confirm it"}</Text>
                  ) : null}
                </View>
              )} />
            <Section title={`Closed ${running.closed.length}`} items={running.closed} wide={wide} onOpen={(id) => navigation.navigate("ShipmentDetail", { shipmentId: id })} />
            {/* Drafts the office started and left: open Capture to finish them. */}
            <Section title={`Drafts ${running.drafts.length}`} items={running.drafts} wide={wide} onOpen={(id) => navigation.navigate("Capture", { shipmentId: id })} />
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

function InboxCardView({ card, shipments, busy, onPress }: { card: InboxCard; shipments: Shipment[]; busy: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { icon, tone, action } = KIND[card.kind];
  const { bg, fg } = toneColours(colors, tone);
  const label = tagLabel(card, shipments[0]);
  // A driver's draft has no supplier yet, so its card names the driver and the plate instead.
  const heading = card.kind === "clean" || card.kind === "papers" || !shipments[0] ? card.title : whoToWhom(shipments[0]);
  return (
    <Card style={styles.cell}>
      <View style={[styles.tag, { backgroundColor: bg }]} accessibilityRole="text" accessibilityLabel={label}>
        <Ionicons name={icon} size={iconSize.sm} color={fg} />
        <Text style={[styles.tagLabel, { color: fg }]}>{label}</Text>
      </View>
      <Text style={[styles.heading, { color: colors.text }]}>{heading}</Text>
      {card.kind === "clean" ? <Text style={[styles.reason, { color: colors.textMuted }]}>{shipments.map(whoToWhom).join(" · ")}</Text> : null}
      <Text style={[styles.reason, { color: colors.textMuted }]}>{card.reason}</Text>
      <AppButton label={action} variant={card.kind === "clean" ? "primary" : "secondary"} loading={busy} onPress={onPress} style={styles.alignStart} accessibilityHint={card.kind === "clean" ? "Approves these shipments; ones that need a UIT are sent to ANAF" : undefined} />
    </Card>
  );
}

function Section({ title, items, wide, onOpen, extra, hideReadyBadge }: { title: string; items: Shipment[]; wide: boolean; onOpen: (id: string) => void; extra?: (s: Shipment) => React.ReactNode; hideReadyBadge?: boolean }) {
  const { colors } = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={styles.gap}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text>
      {items.map((s) => (
        <Pressable
          key={s.id}
          onPress={() => onOpen(s.id)}
          accessibilityRole="button"
          accessibilityLabel={`Open shipment ${whoToWhom(s)}`}
          style={(state) => [styles.runRow, wide && styles.runRowWide, { backgroundColor: state.pressed ? colors.primarySoft : colors.surface, borderColor: colors.border }, focusRing(state, colors.text)]}
        >
          <View style={[styles.runMain, styles.gapSm]}>
            <Text style={[styles.heading, { color: colors.text }]}>{whoToWhom(s)}</Text>
            <View style={styles.inline}>
              {hideReadyBadge && s.status === "ready" ? null : <StatusBadge status={s.status} />}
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
  tabLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body + 2, letterSpacing: 0.8, textTransform: "uppercase" },
  row: { gap: spacing.lg },
  rowWide: { flexDirection: "row" },
  cell: { flex: 1 },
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
  plate: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body, letterSpacing: 1, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
});
