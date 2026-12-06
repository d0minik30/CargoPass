/**
 * web/screens/ShipmentDetailScreen.tsx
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
import QRCode from "react-native-qrcode-svg";
import { Card } from "../../components/Card";
import { PaperLabel } from "../components/PaperLabel";
import { RemovePageButton } from "../components/RemovePageButton";
import { Screen } from "../../components/Screen";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import { Plate } from "../../components/Plate";
import { Stamp } from "../../components/Stamp";
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { OperatorStackParamList } from "../../navigation/types";
import { needsUit } from "../logic/inbox";
import { formatUit } from "../logic/sources";
import { errorMessage } from "../../services/apiClient";
import { approveVehicleChange, confirmDelivery, deleteShipment, getShipment, listDrivers, refuseVehicleChange } from "../services/shipments";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, qrColors, radius, roadColors, spacing } from "../../theme/tokens";
import type { Driver, Shipment, ShipmentStatus } from "../../types";
import { uitValidity } from "../../utils/uitValidity";
import { useWebStrings } from "../i18n/useWebStrings";

type Props = NativeStackScreenProps<OperatorStackParamList, "ShipmentDetail">;

/** PROJECT.md §2.5 order. */
const TIMELINE: ShipmentStatus[] = ["draft", "needs_review", "ready", "submitted", "declared", "delivered", "closed"];

export function ShipmentDetailScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const t = useWebStrings();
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
  if (!shipment) return <LoadingView label={t.common.loadingShipment} />;

  const validity = shipment.uitStartDate && shipment.uitValidityDays ? uitValidity(shipment.uitStartDate, shipment.uitValidityDays) : null;
  const expired = shipment.status === "declared" && !!validity?.expired;
  const endsSoon = shipment.status === "declared" && !!validity && !validity.expired && validity.daysLeft <= 1;
  const driver = drivers.find((d) => d.id === shipment.driverId);
  const canConfirm = shipment.status === "delivered";
  const closed = shipment.status === "closed";
  const noUit = !needsUit(shipment);
  const named = TIMELINE.map((s): [ShipmentStatus, string] => [s, t.status[s]]);
  const timeline = noUit ? named.filter(([s]) => s !== "submitted" && s !== "declared").map(([s, l]): [ShipmentStatus, string] => [s, s === "ready" ? t.common.withTheDriver : l]) : named; // nothing is sent to ANAF
  const reached = timeline.findIndex(([s]) => s === shipment.status);
  const audit = [...shipment.audit].sort((a, b) => b.at.localeCompare(a.at));
  const buttons: [string, "full" | "partial" | "rejected", "primary" | "secondary" | "danger"][] = [
    [t.detail.confirmFull, "full", "primary"], [t.detail.confirmPartial, "partial", "secondary"], [t.detail.reject, "rejected", "danger"],
  ];

  return (
    <Screen scroll>
      <View style={styles.page}>
        <View style={styles.row}>
          <StatusBadge status={noUit && shipment.status === "ready" ? "noUit" : expired ? "expired" : shipment.status} />
          <Text style={[styles.title, { color: colors.text }]}>{shipment.partner.name ?? shipment.id}</Text>
        </View>
        {loadError ? <Banner tone="warning" title={t.common.couldNotRefresh} message={loadError} /> : null}

        {shipment.uit ? (
          // The same yellow pass the driver carries: code and countdown, a tear line, the QR on the stub.
          <View style={styles.pass}>
            <View style={styles.passMain}>
              <Text style={styles.passLabel}>{t.detail.uitPass}</Text>
              <Text selectable style={styles.uit}>{formatUit(shipment.uit)}</Text>
              {shipment.status === "closed" ? <Stamp label={t.detail.closedStamp} detail={t.detail.closedStampDetail} color={colors.success} /> : null}
              {validity && shipment.uitStartDate && shipment.uitValidityDays && shipment.status !== "closed" ? <UitCountdown startDate={shipment.uitStartDate} validityDays={shipment.uitValidityDays} /> : null}
            </View>
            <View style={styles.tearLine} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={[styles.notch, styles.notchTop, { backgroundColor: colors.background }]} />
              <View style={styles.tearDashes} />
              <View style={[styles.notch, styles.notchBottom, { backgroundColor: colors.background }]} />
            </View>
            <View style={styles.passStub} accessibilityRole="image" accessibilityLabel={t.detail.uitQr}>
              <QRCode value={shipment.uit} size={PASS_QR} backgroundColor={qrColors.background} color={qrColors.foreground} quietZone={spacing.sm} />
            </View>
          </View>
        ) : null}
        {expired ? <Banner tone="danger" title={t.detail.expiredTitle} message={t.detail.expiredText} /> : null}
        {noUit ? (
          <>
            <Banner tone="info" title={t.common.noUitNeeded} message={shipment.declarationNeeded?.reason ?? t.detail.belowThresholds} />
            {shipment.status === "ready" ? <Text style={[styles.body, { color: colors.textMuted }]}>{t.detail.onPhoneNoUit}</Text> : null}
          </>
        ) : null}
        {endsSoon ? <Banner tone="warning" message={t.detail.endsTomorrow} /> : null}

        {shipment.truckChange ? (
          <Card title={t.detail.truckChange}>
            <View style={styles.row} accessibilityRole="text">
              <Ionicons name="swap-horizontal" size={iconSize.md} color={colors.warning} />
              <Text style={[styles.body, { color: colors.text }]}>{t.detail.newTruck(shipment.transport.plate ?? t.detail.noPlate, shipment.truckChange.plate)}</Text>
            </View>
            <AppTextField label={t.detail.noteAnaf} placeholder={t.detail.noteAnafPlaceholder} value={anafNote} onChangeText={setAnafNote} maxLength={200} showCounter />
            {changeError ? <Banner tone="danger" title={t.detail.couldNotChange} message={changeError} /> : null}
            <View style={styles.buttons}>
              <AppButton label={t.detail.approveChange} loading={changing === "approve"} disabled={!!changing} onPress={() => void decideTruck("approve", shipment.truckChange!.plate)} />
              <AppButton label={t.detail.refuseChange} variant="secondary" loading={changing === "refuse"} disabled={!!changing} onPress={() => void decideTruck("refuse", shipment.truckChange!.plate)} />
            </View>
            {changing === "approve" ? <Text style={[styles.body, { color: colors.textMuted }]} accessibilityLiveRegion="polite">{t.common.sendingToAnaf}</Text> : null}
          </Card>
        ) : null}

        <Card title={t.detail.driverAndTruck}>
          <Text style={[styles.body, { color: colors.text }]}>{driver?.name ?? (shipment.driverId ? t.detail.driver : t.detail.noDriver)}</Text>
          {shipment.transport.plate ? <Plate plate={shipment.transport.plate} /> : <Text style={[styles.plate, { color: colors.text }]}>{t.detail.noPlate}</Text>}
        </Card>

        <Card title={t.detail.confirmDelivery}>
          {shipment.confirmation ? (
            <Text style={[styles.body, { color: colors.text }]}>{t.detail.confirmed[shipment.confirmation]}</Text>
          ) : closed ? null : (
            <Text style={[styles.body, { color: colors.textMuted }]}>{canConfirm ? t.detail.reported : t.detail.notReported}</Text>
          )}
          {noUit && canConfirm ? <Text style={[styles.body, { color: colors.textMuted }]}>{t.detail.noAnafConfirm}</Text> : null}
          {confirmError ? <Banner tone="danger" title={t.detail.couldNotConfirm} message={confirmError} /> : null}
          {closed ? null : (
            // Once closed the answer is final: no greyed-out buttons that suggest it could still change.
            <View style={styles.buttons}>
              {buttons.map(([label, kind, variant]) => (
                <AppButton key={kind} label={label} variant={variant} loading={confirming === kind} disabled={!canConfirm || !!confirming} onPress={() => void confirm(kind)} />
              ))}
            </View>
          )}
          {canConfirm ? (
            <AppTextField label={t.detail.noteDelivery} placeholder={t.detail.noteDeliveryPlaceholder} value={note} onChangeText={setNote} maxLength={200} showCounter multiline />
          ) : null}
        </Card>

        <Card title={t.detail.documents}>
          {shipment.documents.length ? [...shipment.documents].reverse().map((d) => (
            <View key={d.id} style={styles.entry}>
              <View style={styles.row}>
                <Ionicons name="document-text-outline" size={iconSize.md} color={colors.text} />
                <Text style={[styles.body, { color: colors.text }]}>{t.doc[d.kind]}</Text>
              </View>
              <PaperLabel document={d} />
            </View>
          )) : <Text style={[styles.body, { color: colors.textMuted }]}>{t.detail.noDocuments}</Text>}
        </Card>

        <Card title={t.detail.timeline}>
          {timeline.map(([status, label], i) => (
            <View key={status} style={styles.row} accessibilityRole="text" accessibilityLabel={t.detail.reached(label, i <= reached)}>
              <Ionicons name={i <= reached ? "checkmark-circle" : "ellipse-outline"} size={iconSize.md} color={i <= reached ? colors.success : colors.textMuted} />
              <Text style={[styles.body, { color: i <= reached ? colors.text : colors.textMuted }]}>{label}</Text>
            </View>
          ))}
        </Card>

        <Card title={t.detail.audit}>
          {audit.length ? audit.map((e, i) => (
            <View key={i} style={styles.entry}>
              <Text style={[styles.note, { color: colors.textMuted }]}>{new Date(e.at).toLocaleString("en-GB")} · {e.who}</Text>
              <Text style={[styles.body, { color: colors.text }]}>{e.what}</Text>
            </View>
          )) : <Text style={[styles.body, { color: colors.textMuted }]}>{t.detail.nothingRecorded}</Text>}
        </Card>

        {/* Any status: a UIT still running is warned about, since removing it here does not cancel it at ANAF. */}
        <RemovePageButton label={t.review.removeShipment} errorTitle={t.review.couldNotRemove} confirmLabel={t.review.removeShipmentYes}
          confirmText={shipment.uit && shipment.status !== "closed" ? t.detail.removeDeclaredConfirm : t.review.removeShipmentConfirm}
          onRemove={async () => { await deleteShipment(shipmentId); navigation.navigate("Inbox"); }} />
      </View>
    </Screen>
  );
}

const PASS_QR = 104;
const PASS_NOTCH = 22;

const styles = StyleSheet.create({
  pass: { flexDirection: "row", backgroundColor: roadColors.sign, borderRadius: radius.lg, overflow: "hidden" },
  passMain: { flex: 1, padding: spacing.lg, gap: spacing.md },
  passLabel: { color: roadColors.onSign, fontFamily: fontFamily.semibold, fontSize: fontSize.small, letterSpacing: 1.2, textTransform: "uppercase" },
  passStub: { justifyContent: "center", alignItems: "center", paddingHorizontal: spacing.lg },
  tearLine: { width: PASS_NOTCH, alignItems: "center" },
  tearDashes: { flex: 1, borderLeftWidth: 2, borderStyle: "dashed", borderColor: roadColors.onSign, opacity: 0.45 },
  notch: { width: PASS_NOTCH, height: PASS_NOTCH, borderRadius: PASS_NOTCH / 2 },
  notchTop: { marginTop: -PASS_NOTCH / 2 },
  notchBottom: { marginBottom: -PASS_NOTCH / 2 },
  page: { width: "100%", maxWidth: 960, alignSelf: "center", gap: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  title: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.heading, lineHeight: lineHeight.heading },
  uit: { color: roadColors.onSign, fontFamily: fontFamily.mono, fontSize: fontSize.heading, lineHeight: lineHeight.heading, letterSpacing: 0 },
  plate: { fontFamily: fontFamily.mono, fontSize: fontSize.title, lineHeight: lineHeight.title, letterSpacing: 0 },
  body: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  note: { fontFamily: fontFamily.medium, fontSize: fontSize.small, lineHeight: lineHeight.small },
  entry: { gap: 2 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
});
