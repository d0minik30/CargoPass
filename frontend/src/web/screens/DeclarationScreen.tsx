/**
 * web/screens/DeclarationScreen.tsx
 *
 * What: shows the read-only XML and its ANAF schema check, and sends the declaration (spec §5.2 Declaration).
 * Why:  the operator sees exactly what goes to ANAF; a refusal or an outage is explained here, never silent.
 */
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppButton } from "../../components/AppButton";
import { Card } from "../../components/Card";
import { Screen } from "../../components/Screen";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import { Stamp } from "../../components/Stamp";
import { StatusBadge } from "../../components/StatusBadge";
import type { OperatorStackParamList } from "../../navigation/types";
import { ApiError, errorMessage } from "../../services/apiClient";
import { getShipment, getXml, submitShipment } from "../services/shipments";
import { useTheme } from "../../theme/ThemeContext";
import { useWebStrings } from "../i18n/useWebStrings";
import { fontFamily, fontSize, iconSize, lineHeight, radius, spacing } from "../../theme/tokens";
import type { Shipment } from "../../types";

type Props = NativeStackScreenProps<OperatorStackParamList, "Declaration">;
type Xml = { xml: string; valid: boolean; errors: string[] };


export function DeclarationScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const t = useWebStrings();
  const { shipmentId } = route.params;
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [xml, setXml] = useState<Xml | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<{ message: string; anafDown: boolean } | null>(null);
  const [refused, setRefused] = useState(false);
  const [notNeeded, setNotNeeded] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await getShipment(shipmentId);
      setXml(s.status === "ready" ? await getXml(shipmentId) : null);
      setShipment(s);
      setLoadError(null);
    } catch (caught) {
      setLoadError(errorMessage(caught));
    }
  }, [shipmentId]);

  useEffect(() => void load(), [load]);

  const send = async () => {
    if (sending) return;
    setSending(true);
    setSendError(null);
    try {
      const s = await submitShipment(shipmentId);
      if (s.status === "needs_review") setRefused(true);
      else navigation.replace("ShipmentDetail", { shipmentId });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === "NOT_NEEDED") {
        setNotNeeded(caught.message);
        return;
      }
      setSendError({ message: errorMessage(caught), anafDown: caught instanceof ApiError && caught.status === 502 });
    } finally {
      setSending(false);
    }
  };

  if (loadError && !shipment) return <ErrorView message={loadError} onRetry={() => void load()} />;
  if (!shipment) return <LoadingView label={t.declaration.loading} />;

  const open = (screen: "ShipmentDetail" | "Review") => () => navigation.replace(screen, { shipmentId });

  // Anything but "ready" has no Send button: say what the next step is.
  let next: React.ReactNode = null;
  if (notNeeded) {
    next = (
      <>
        <Banner tone="info" title={t.common.noUitNeeded} message={notNeeded} />
        <AppButton label={t.common.openShipment} icon="open-outline" onPress={open("ShipmentDetail")} style={styles.alignStart} />
      </>
    );
  } else if (refused || shipment.status === "needs_review" || shipment.status === "draft") {
    next = (
      <>
        {refused ? <Banner tone="danger" title={t.common.anafRefused} message={t.declaration.refusedText} /> : null}
        {!refused ? <Text style={[styles.body, { color: colors.textMuted }]}>{t.declaration.notApproved}</Text> : null}
        <AppButton label={t.declaration.backToReview} icon="arrow-back" onPress={open("Review")} style={styles.alignStart} />
      </>
    );
  } else if (shipment.status === "submitted") {
    next = <Text style={[styles.body, { color: colors.textMuted }]}>{t.declaration.processing}</Text>;
  } else if (shipment.status !== "ready") {
    next = <Text style={[styles.body, { color: colors.textMuted }]}>{t.declaration.alreadyWithAnaf}</Text>;
  }
  const showXml = xml && !refused && !notNeeded;

  return (
    <Screen scroll>
      <View style={styles.page}>
        {notNeeded ? null : <StatusBadge status={sending ? "submitted" : shipment.status} />}
        {showXml ? (
          <>
            {xml.valid ? (
              <View style={styles.stamp}>
                <Stamp label={t.declaration.validStamp} detail={t.declaration.validStampDetail} color={colors.success} />
              </View>
            ) : (
              <View style={styles.row} accessibilityRole="text">
                <Ionicons name="close-circle" size={iconSize.md} color={colors.danger} />
                <Text style={[styles.body, { color: colors.danger, fontFamily: fontFamily.semibold }]}>{t.declaration.invalid}</Text>
              </View>
            )}
            {xml.errors.map((e, i) => <Banner key={i} tone="danger" message={e} />)}
            <Card title={t.declaration.xml}>
              <Text selectable style={[styles.xml, { color: colors.text, backgroundColor: colors.background }]}>{xml.xml}</Text>
            </Card>
            {sendError ? (
              <Banner tone="danger" title={sendError.anafDown ? t.declaration.cannotReach : t.declaration.couldNotSend} message={sendError.anafDown ? t.declaration.stillReady(sendError.message) : sendError.message} />
            ) : null}
            {sending ? <Text style={[styles.body, { color: colors.textMuted }]} accessibilityLiveRegion="polite">{t.declaration.sendingProcessing}</Text> : null}
            <View style={styles.row}>
              <AppButton label={sendError ? t.common.tryAgain : t.declaration.send} icon="send" loading={sending} disabled={!xml.valid} onPress={() => void send()} />
              <Text style={[styles.note, { color: colors.textMuted }]}>{t.common.simulatedAnaf}</Text>
            </View>
          </>
        ) : (
          next
        )}
        {!notNeeded && shipment.status !== "ready" && shipment.status !== "needs_review" && shipment.status !== "draft" ? (
          <AppButton label={t.common.openShipment} icon="open-outline" variant="secondary" onPress={open("ShipmentDetail")} style={styles.alignStart} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stamp: { paddingVertical: spacing.sm, paddingLeft: spacing.xs },
  page: { width: "100%", maxWidth: 960, alignSelf: "center", gap: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  body: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
  note: { fontFamily: fontFamily.medium, fontSize: fontSize.small },
  xml: { fontFamily: fontFamily.mono, fontSize: fontSize.small, lineHeight: lineHeight.small, padding: spacing.md, borderRadius: radius.sm },
  alignStart: { alignSelf: "flex-start" },
});
