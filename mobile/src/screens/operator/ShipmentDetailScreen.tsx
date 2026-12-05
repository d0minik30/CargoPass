/**
 * screens/operator/ShipmentDetailScreen.tsx
 *
 * What: one shipment after it was sent: status, UIT and countdown, driver and plate, delivery
 *       confirmation, timeline and audit log (spec §5.2 ShipmentDetail).
 * Why:  the operator closes the loop here: confirm what arrived, and see what happened and when.
 */
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Card } from "../../components/Card";
import { DOCUMENT_LABEL } from "../../components/DocumentViewer";
import { PaperLabel } from "../../components/PaperLabel";
import { Screen } from "../../components/Screen";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { OperatorStackParamList } from "../../navigation/types";
import { needsUit } from "../../operator/inbox";
import { formatUit } from "../../operator/sources";
import { errorMessage } from "../../services/apiClient";
import { approveVehicleChange, confirmDelivery, getShipment, listDrivers, refuseVehicleChange } from "../../services/shipments";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, spacing } from "../../theme/tokens";
import type { Driver, Shipment, ShipmentStatus } from "../../types";
import { uitValidity } from "../../utils/uitValidity";

type Props = NativeStackScreenProps<OperatorStackParamList, "ShipmentDetail">;

/** PROJECT.md §2.5 order. */
const TIMELINE: [ShipmentStatus, string][] = [
  ["draft", "Draft"], ["needs_review", "Needs review"], ["ready", "Ready to send"], ["submitted", "Sent to ANAF"],
  ["declared", "Declared"], ["delivered", "Delivered"], ["closed", "Closed"],
];
const CONFIRMED = { full: "full delivery", partial: "partial delivery", rejected: "rejection" } as const;

export function ShipmentDetailScreen({ route }: Props) {
  const { colors } = useTheme();
  const { shipmentId } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"full" | "partial" | "rejected" | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [changing, setChanging] = useState<"approve" | "refuse" | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [anafNote, setAnafNote] = useState("");
  // A new truck report starts clean: no error or note left over from the previous one.
  const reportedPlate = shipment?.truckChange?.plate;
  useEffect(() => {
    setChangeError(null);
    setAnafNote("");
  }, [reportedPlate]);

  const load = useCallback(async () => {
    try {
      setShipment(await getShipment(shipmentId));
      setLoadError(null);
    } catch (caught) {
      setLoadError(errorMessage(caught));
    }
  }, [shipmentId]);

  usePoll(load);
  useEffect(() => void listDrivers().then(setDrivers).catch(() => {}), []); // the driver name is a nicety: the plate still shows

  const confirm = async (kind: "full" | "partial" | "rejected") => {
    if (confirming) return;
    setConfirming(kind);
    setConfirmError(null);
    try {
      setShipment(await confirmDelivery(shipmentId, kind, kind === "full" ? undefined : note.trim() || undefined));
    } catch (caught) {
      setConfirmError(errorMessage(caught));
    } finally {
      setConfirming(null);
    }
  };

  /** Approve sends ANAF the new truck for the same UIT; refuse only drops the driver's request. */
  const decideTruck = async (decision: "approve" | "refuse", plate: string) => {
    if (changing) return;
    setChanging(decision);
    setChangeError(null);
    try {
      setShipment(decision === "approve" ? await approveVehicleChange(shipmentId, plate, anafNote.trim() || undefined) : await refuseVehicleChange(shipmentId));
      setAnafNote("");
    } catch (caught) {
      setChangeError(errorMessage(caught));
    } finally {
      setChanging(null);
    }
  };

  if (loadError && !shipment) return <ErrorView message={loadError} onRetry={() => void load()} />;
  if (!shipment) return <LoadingView label="Loading shipment..." />;

  const validity = shipment.uitStartDate && shipment.uitValidityDays ? uitValidity(shipment.uitStartDate, shipment.uitValidityDays) : null;
  const expired = shipment.status === "declared" && !!validity?.expired;
  const endsSoon = shipment.status === "declared" && !!validity && !validity.expired && validity.daysLeft <= 1;
  const driver = drivers.find((d) => d.id === shipment.driverId);
  const canConfirm = shipment.status === "delivered";
  const noUit = !needsUit(shipment);
  const timeline = noUit ? TIMELINE.filter(([s]) => s !== "submitted" && s !== "declared").map(([s, l]): [ShipmentStatus, string] => [s, s === "ready" ? "With the driver" : l]) : TIMELINE; // nothing is sent to ANAF
  const reached = timeline.findIndex(([s]) => s === shipment.status);
  const audit = [...shipment.audit].sort((a, b) => b.at.localeCompare(a.at));
  const buttons: [string, "full" | "partial" | "rejected", "primary" | "secondary" | "danger"][] = [
    ["Confirm full delivery", "full", "primary"], ["Confirm partial delivery", "partial", "secondary"], ["Reject delivery", "rejected", "danger"],
  ];

  return (
    <Screen scroll>
      <View style={styles.page}>
        <View style={styles.row}>
          <StatusBadge status={noUit && shipment.status === "ready" ? "noUit" : expired ? "expired" : shipment.status} />
          <Text style={[styles.title, { color: colors.text }]}>{shipment.partner.name ?? shipment.id}</Text>
        </View>
        {loadError ? <Banner tone="warning" title="Could not refresh" message={loadError} /> : null}

        {shipment.uit ? (
          <Card title="UIT">
            <Text selectable style={[styles.uit, { color: colors.text }]}>{formatUit(shipment.uit)}</Text>
            {validity && shipment.uitStartDate && shipment.uitValidityDays && shipment.status !== "closed" ? <UitCountdown startDate={shipment.uitStartDate} validityDays={shipment.uitValidityDays} /> : null}
          </Card>
        ) : null}
        {expired ? <Banner tone="danger" title="The UIT expired" message="The goods were never confirmed as delivered. Reject it and declare it again." /> : null}
        {noUit ? (
          <>
            <Banner tone="info" title="No UIT needed" message={shipment.declarationNeeded?.reason ?? "This load is below the ANAF thresholds."} />
            {shipment.status === "ready" ? <Text style={[styles.body, { color: colors.textMuted }]}>On the driver's phone, no UIT needed</Text> : null}
          </>
        ) : null}
        {endsSoon ? <Banner tone="warning" message="The UIT ends tomorrow. Ask the driver to report the delivery." /> : null}

        {shipment.truckChange ? (
          <Card title="Truck change">
            <View style={styles.row} accessibilityRole="text">
              <Ionicons name="swap-horizontal" size={iconSize.md} color={colors.warning} />
              <Text style={[styles.body, { color: colors.text }]}>The driver reports a new truck: {shipment.transport.plate ?? "no plate"} → {shipment.truckChange.plate}</Text>
            </View>
            <AppTextField label="Note for ANAF (optional)" placeholder="Why the truck changed" value={anafNote} onChangeText={setAnafNote} maxLength={200} showCounter />
            {changeError ? <Banner tone="danger" title="Could not change the truck" message={changeError} /> : null}
            <View style={styles.buttons}>
              <AppButton label="Approve vehicle change" loading={changing === "approve"} disabled={!!changing} onPress={() => void decideTruck("approve", shipment.truckChange!.plate)} />
              <AppButton label="Refuse change" variant="secondary" loading={changing === "refuse"} disabled={!!changing} onPress={() => void decideTruck("refuse", shipment.truckChange!.plate)} />
            </View>
            {changing === "approve" ? <Text style={[styles.body, { color: colors.textMuted }]} accessibilityLiveRegion="polite">Sending to ANAF…</Text> : null}
          </Card>
        ) : null}

        <Card title="Driver and truck">
          <Text style={[styles.body, { color: colors.text }]}>{driver?.name ?? (shipment.driverId ? "Driver" : "No driver assigned")}</Text>
          <Text style={[styles.plate, { color: colors.text }]}>{shipment.transport.plate ?? "No plate"}</Text>
        </Card>

        <Card title="Confirm delivery">
          {shipment.confirmation ? (
            <Text style={[styles.body, { color: colors.text }]}>You confirmed this shipment: {CONFIRMED[shipment.confirmation]}.</Text>
          ) : (
            <Text style={[styles.body, { color: colors.textMuted }]}>{canConfirm ? "The driver reported the delivery. Confirm what arrived." : "Available once the driver reports the delivery."}</Text>
          )}
          {noUit && canConfirm ? <Text style={[styles.body, { color: colors.textMuted }]}>No ANAF confirmation needed</Text> : null}
          {confirmError ? <Banner tone="danger" title="Could not confirm" message={confirmError} /> : null}
          <View style={styles.buttons}>
            {buttons.map(([label, kind, variant]) => (
              <AppButton key={kind} label={label} variant={variant} loading={confirming === kind} disabled={!canConfirm || !!confirming} onPress={() => void confirm(kind)} />
            ))}
          </View>
          {canConfirm ? (
            <AppTextField label="Note for a partial or rejected delivery (optional)" placeholder="What was missing or refused" value={note} onChangeText={setNote} maxLength={200} showCounter multiline />
          ) : null}
        </Card>

        <Card title="Documents">
          {shipment.documents.length ? [...shipment.documents].reverse().map((d) => (
            <View key={d.id} style={styles.entry}>
              <View style={styles.row}>
                <Ionicons name="document-text-outline" size={iconSize.md} color={colors.text} />
                <Text style={[styles.body, { color: colors.text }]}>{DOCUMENT_LABEL[d.kind]}</Text>
              </View>
              <PaperLabel document={d} />
            </View>
          )) : <Text style={[styles.body, { color: colors.textMuted }]}>No documents yet.</Text>}
        </Card>

        <Card title="Timeline">
          {timeline.map(([status, label], i) => (
            <View key={status} style={styles.row} accessibilityRole="text" accessibilityLabel={`${label}: ${i <= reached ? "reached" : "not yet"}`}>
              <Ionicons name={i <= reached ? "checkmark-circle" : "ellipse-outline"} size={iconSize.md} color={i <= reached ? colors.success : colors.textMuted} />
              <Text style={[styles.body, { color: i <= reached ? colors.text : colors.textMuted }]}>{label}</Text>
            </View>
          ))}
        </Card>

        <Card title="Audit log">
          {audit.length ? audit.map((e, i) => (
            <View key={i} style={styles.entry}>
              <Text style={[styles.note, { color: colors.textMuted }]}>{new Date(e.at).toLocaleString("en-GB")} · {e.who}</Text>
              <Text style={[styles.body, { color: colors.text }]}>{e.what}</Text>
            </View>
          )) : <Text style={[styles.body, { color: colors.textMuted }]}>Nothing recorded yet.</Text>}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 960, alignSelf: "center", gap: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  title: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.heading, lineHeight: lineHeight.heading },
  uit: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.heading, lineHeight: lineHeight.heading, letterSpacing: 1 },
  plate: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title, lineHeight: lineHeight.title, letterSpacing: 1 },
  body: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  note: { fontFamily: fontFamily.medium, fontSize: fontSize.small, lineHeight: lineHeight.small },
  entry: { gap: 2 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
});
