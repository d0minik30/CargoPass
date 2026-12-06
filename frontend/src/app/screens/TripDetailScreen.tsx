/**
 * app/screens/TripDetailScreen.tsx
 *
 * What: one trip in one of its states:
 *         papers     the papers the driver sent, still with the office
 *         waiting    "Waiting for the office" until ANAF issues the UIT
 *         noUit      "No UIT needed for this load" + the reason, DELIVERED (no UIT, QR or truck change)
 *         declared   the yellow UIT block: code, QR, countdown, DELIVERED, TRUCK CHANGED
 *         expired    the UIT ran out: call the office
 *         delivered  "Delivered, waiting for the office"
 *         closed     "Trip closed by the office"
 *       Every open trip can take more photos (a CMR from the road).
 * Why:  the driver shows the UIT at a roadside check; one task per screen.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";
import { AppButton } from "../../components/AppButton";
import { AppTextField } from "../../components/AppTextField";
import { Banner, ErrorView, LoadingView } from "../../components/StateViews";
import { Plate } from "../../components/Plate";
import { RouteLine } from "../../components/RouteLine";
import { Stamp } from "../../components/Stamp";
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { TripDetailProps } from "../../navigation/types";
import { driverError } from "../i18n/driverErrors";
import { useCurrentDriver } from "../services/DriverContext";
import { loadMyTrips, markDelivered, offlineMessage, reportTruckChange } from "../services/driver";
import { notifyTripUpdates } from "../services/expiryNotifications";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, qrColors, radius, spacing } from "../../theme/tokens";
import type { DriverTrip } from "../../types";
import { DRIVER_MAX_WIDTH } from "./MyTripsScreen";
import { canDeliver, isPlate, noUitReason, normalisePlate, tripState, tripTitle } from "./tripState";
import { useStrings } from "../../i18n/LanguageContext";

const QR_SIZE = 200;
/** The ticket notches on the UIT pass. */
const NOTCH = 30;
/** "8K3MXT6W2Q9D4F12" -> "8K3M-XT6W-2Q9D-4F12", as ANAF shows it; the QR keeps the plain 16 characters. */
const groupUit = (uit: string): string => uit.replace(/(.{4})(?=.)/g, "$1-");

export function TripDetailScreen({ route, navigation }: TripDetailProps) {
  const { tripId } = route.params;
  const { colors } = useTheme();
  const t = useStrings();
  // Android draws under the button bar: keep the last item (e.g. "Add CMR photo") above it.
  const { bottom } = useSafeAreaInsets();
  // Android (edge to edge) lays the keyboard over the screen: pad by its height and scroll the
  // TRUCK CHANGED plate box above it, so the driver sees what they type.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const driver = useCurrentDriver();
  const [trip, setTrip] = useState<DriverTrip | null | undefined>(undefined); // undefined = loading, null = not found
  const [error, setError] = useState<string | null>(null); // loading the trip
  const [offlineSince, setOfflineSince] = useState<string | null>(null); // set = showing the saved copy
  const [saveError, setSaveError] = useState<string | null>(null); // the Delivered tap; the 3 s refresh must not clear it
  const [refreshing, setRefreshing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newPlate, setNewPlate] = useState<string | null>(null); // null = the TRUCK CHANGED form is closed
  // A truck change that arrives while "Yes, delivered" is open closes it (Delivered waits for the office).
  const deliverable = trip ? canDeliver(trip) : false;
  useEffect(() => {
    if (!deliverable) setConfirming(false);
  }, [deliverable]);

  // shortcut: no single-trip route (GET /drivers/:id/trips/:tripId), so the list is filtered; fine for a driver's few trips.
  const load = useCallback(async () => {
    try {
      const { trips, offlineSince: since } = await loadMyTrips(driver.id);
      setTrip(trips.find((t) => t.id === tripId) ?? null);
      if (since === null) void notifyTripUpdates(trips, t, driver.id); // the office may answer while the trip is open
      setOfflineSince(since);
      setError(null);
    } catch (caught) {
      setError(driverError(caught, t));
    }
  }, [driver.id, tripId, t]);

  // On focus and every 3 s: the office's changes (new UIT, closed) show up with no pull to refresh.
  usePoll(load);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const deliver = async (): Promise<void> => {
    setSaving(true);
    setSaveError(null);
    try {
      await markDelivered(driver.id, tripId);
      setConfirming(false);
      await load();
    } catch (caught) {
      setSaveError(driverError(caught, t));
    } finally {
      setSaving(false);
    }
  };

  const sendTruckChange = async (plate: string): Promise<void> => {
    setSaving(true);
    setSaveError(null);
    try {
      setTrip(await reportTruckChange(driver.id, tripId, normalisePlate(plate)));
      setNewPlate(null);
    } catch (caught) {
      setSaveError(driverError(caught, t));
    } finally {
      setSaving(false);
    }
  };

  if (trip === undefined) return error ? <ErrorView message={error} onRetry={() => void load()} /> : <LoadingView label={t.trip.loading} />;
  if (trip === null) return <ErrorView message={t.trip.notAssigned} onRetry={() => navigation.goBack()} />;

  const state = tripState(trip);

  return (
    <ScrollView
      ref={scrollRef}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.page, { paddingBottom: spacing.lg + (keyboard || bottom) }]}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => {
        if (keyboard > 0 && newPlate !== null) scrollRef.current?.scrollToEnd({ animated: true });
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
    >
      <View style={styles.head}>
        <StatusBadge status={state} />
        {state !== "papers" && trip.routeTo ? (
          <View accessibilityRole="header">
            <RouteLine from={trip.routeFrom} to={trip.routeTo} size="lg" />
          </View>
        ) : (
          <Text accessibilityRole="header" style={[styles.route, { color: colors.text }]}>
            {tripTitle(trip, t.trips.papersTitle)}
          </Text>
        )}
        <Text style={[styles.client, { color: colors.textMuted }]}>{trip.clientName}</Text>
        {trip.documentCount > 0 ? <Text style={[styles.client, { color: colors.textMuted }]}>{t.trips.photosSent(trip.documentCount)}</Text> : null}
        <Plate plate={trip.plate} size="lg" accessibilityLabel={t.trip.truck(trip.plate)} />
      </View>

      {offlineSince ? <Banner tone="warning" title={t.common.noInternet} message={offlineMessage(offlineSince, t)} /> : null}
      {saveError ? <Banner tone="danger" title={t.common.notSaved} message={saveError} /> : null}

      {state === "papers" ? (
        <Notice icon="paper-plane-outline" title={t.trip.papersTitle} text={t.trip.papersText}>
          {trip.sentPages
            ? (["invoice", "cmr"] as const).map((kind) => {
                const n = trip.sentPages![kind];
                return (
                  <View key={kind} style={styles.sentRow}>
                    <Ionicons name={n > 0 ? "checkmark-circle" : "ellipse-outline"} size={iconSize.md} color={n > 0 ? colors.success : colors.textMuted} />
                    <Text style={[styles.noticeBody, { color: colors.text }]}>
                      {t.papers.slot[kind]}: {n > 0 ? t.papers.pages(n) : t.papers.notAdded}
                    </Text>
                  </View>
                );
              })
            : null}
        </Notice>
      ) : null}

      {state === "waiting" ? (
        <Notice icon="hourglass-outline" title={t.trip.waitingTitle} text={t.trip.waitingText} />
      ) : null}

      {state === "noUit" ? (
        <Notice
          icon="checkmark-circle-outline"
          title={t.trip.noUitTitle}
          text={t.trip.noUitText(noUitReason(trip, t))}
          tone="success"
        />
      ) : null}

      {(state === "declared" || state === "expired") && trip.uit && trip.uitStartDate && trip.uitValidityDays ? (
        <View style={[styles.uitBlock, { backgroundColor: colors.accent }]}>
          <Text style={[styles.uitLabel, { color: colors.onAccent }]}>{t.trip.uitLabel}</Text>
          <Text selectable style={[styles.uitCode, { color: colors.onAccent }]} accessibilityLabel={`UIT ${trip.uit.split("").join(" ")}`}>
            {groupUit(trip.uit)}
          </Text>
          {/* White quiet zone: scanners need contrast around the code, not road-sign yellow. */}
          <View style={styles.qr} accessibilityRole="image" accessibilityLabel={t.trip.qrLabel}>
            <QRCode value={trip.uit} size={QR_SIZE} backgroundColor={qrColors.background} color={qrColors.foreground} quietZone={spacing.md} />
          </View>
          {/* The pass's tear line: two notches in the page colour and a dashed perforation. */}
          <View style={styles.perforation} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.notch, styles.notchLeft, { backgroundColor: colors.background }]} />
            <View style={[styles.tear, { borderColor: colors.onAccent }]} />
            <View style={[styles.notch, styles.notchRight, { backgroundColor: colors.background }]} />
          </View>
          <UitCountdown startDate={trip.uitStartDate} validityDays={trip.uitValidityDays} />
        </View>
      ) : null}

      {state === "expired" ? (
        <Notice icon="call-outline" title={t.trip.expiredTitle} text={t.trip.expiredText} tone="danger" />
      ) : null}

      {state === "declared" && trip.truckChange ? (
        <Notice
          icon="swap-horizontal"
          title={t.trip.truckChangeTitle}
          text={t.trip.truckChangeText(trip.truckChange.plate)}
        />
      ) : null}

      {(state === "declared" || state === "noUit") && !confirming && newPlate === null ? (
        <>
          {canDeliver(trip) ? <AppButton label={t.trip.delivered} icon="checkmark-done" onPress={() => setConfirming(true)} size="large" /> : null}
          {state !== "declared" || trip.truckChange ? null : (
            <AppButton label={t.trip.truckChanged} icon="swap-horizontal" variant="secondary" accessibilityHint={t.trip.truckChangedHint} onPress={() => setNewPlate("")} />
          )}
        </>
      ) : null}

      {state === "declared" && newPlate !== null ? (
        <View style={[styles.confirm, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <AppTextField label={t.trip.newPlate} autoFocus value={newPlate} onChangeText={setNewPlate} autoCapitalize="characters" autoCorrect={false} maxLength={30} placeholder="CJ34XYZ" editable={!saving} />
          <AppButton label={t.trip.sendToOffice} icon="paper-plane" loading={saving} disabled={!isPlate(newPlate)} onPress={() => void sendTruckChange(newPlate)} size="large" />
          <AppButton label={t.common.cancel} variant="secondary" disabled={saving} onPress={() => setNewPlate(null)} />
        </View>
      ) : null}

      {canDeliver(trip) && confirming ? (
        <View style={[styles.confirm, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.confirmText, { color: colors.text }]}>{t.trip.handedOver(trip.clientName)}</Text>
          <AppButton label={t.trip.yesDelivered} icon="checkmark-done" loading={saving} onPress={() => void deliver()} size="large" />
          <AppButton label={t.common.cancel} variant="secondary" disabled={saving} onPress={() => setConfirming(false)} />
        </View>
      ) : null}

      {state === "delivered" ? (
        <Notice icon="cube" title={t.trip.delivered} text={t.trip.deliveredText} tone="success" />
      ) : null}

      {state === "closed" ? (
        <>
          <View style={styles.stamp}><Stamp label={t.trip.closedStamp} detail={trip.uit ? groupUit(trip.uit) : undefined} color={colors.success} /></View>
          <Notice icon="lock-closed" title={t.trip.closedTitle} text={t.trip.closedText} />
        </>
      ) : null}

      {state !== "closed" && !confirming && newPlate === null ? (
        <AppButton
          label={state === "papers" ? t.trip.addPhotos : t.trip.addRoadPhoto}
          icon="camera"
          variant="ghost"
          onPress={() => navigation.navigate("SendPapers", { plate: null, tripId: trip.id, withInvoice: state === "papers" })}
        />
      ) : null}
    </ScrollView>
  );
}

function Notice({ icon, title, text, tone = "neutral", children }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; tone?: "neutral" | "success" | "danger"; children?: React.ReactNode }) {
  const { colors } = useTheme();
  const { bg, fg } = {
    neutral: { bg: colors.surface, fg: colors.text },
    success: { bg: colors.successSoft, fg: colors.success },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: bg, borderColor: colors.border }]} accessibilityRole={tone === "danger" ? "alert" : "text"}>
      <Ionicons name={icon} size={iconSize.lg} color={fg} />
      <View style={styles.noticeText}>
        <Text style={[styles.noticeTitle, { color: fg }]}>{title}</Text>
        <Text style={[styles.noticeBody, { color: colors.text }]}>{text}</Text>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.lg, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center", flexGrow: 1 },
  head: { gap: spacing.sm },
  sentRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  route: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.heading, lineHeight: lineHeight.heading },
  client: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  uitBlock: { borderRadius: radius.md, padding: spacing.lg, gap: spacing.md, alignItems: "stretch", overflow: "hidden" },
  perforation: { height: NOTCH, marginHorizontal: -spacing.lg, flexDirection: "row", alignItems: "center" },
  notch: { width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2 },
  notchLeft: { marginLeft: -NOTCH / 2 },
  notchRight: { marginRight: -NOTCH / 2 },
  tear: { flex: 1, borderTopWidth: 2, borderStyle: "dashed", marginHorizontal: spacing.xs, opacity: 0.5 },
  stamp: { alignItems: "center", paddingVertical: spacing.sm },
  uitLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body, letterSpacing: 1.2, textTransform: "uppercase" },
  // Overpass Mono at 24 px keeps "XXXX-XXXX-XXXX-XXXX" on one line down to 360 dp phones (checked).
  uitCode: { fontFamily: fontFamily.mono, fontSize: 24, lineHeight: 30, letterSpacing: 0 },
  qr: { alignSelf: "center", backgroundColor: qrColors.background, borderRadius: radius.sm, overflow: "hidden" },
  confirm: { borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.md },
  confirmText: { fontFamily: fontFamily.semibold, fontSize: fontSize.title, lineHeight: lineHeight.title },
  notice: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, alignItems: "flex-start" },
  noticeText: { flex: 1, gap: spacing.xs },
  noticeTitle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title, lineHeight: lineHeight.title, textTransform: "uppercase" },
  noticeBody: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
