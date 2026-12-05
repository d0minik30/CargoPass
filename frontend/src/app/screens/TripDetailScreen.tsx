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
 *       Every open trip can take more photos (CMR / aviz from the road).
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
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { TripDetailProps } from "../../navigation/types";
import { errorMessage } from "../../services/apiClient";
import { useCurrentDriver } from "../services/DriverContext";
import { loadMyTrips, markDelivered, offlineMessage, reportTruckChange } from "../services/driver";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { fontFamily, fontSize, iconSize, lineHeight, qrColors, radius, spacing } from "../../theme/tokens";
import type { DriverTrip } from "../../types";
import { DRIVER_MAX_WIDTH, photosSent } from "./MyTripsScreen";
import { canDeliver, isPlate, normalisePlate, tripState, tripTitle } from "./tripState";

const QR_SIZE = 200;
/** "8K3MXT6W2Q9D4F12" -> "8K3M-XT6W-2Q9D-4F12", as ANAF shows it; the QR keeps the plain 16 characters. */
const groupUit = (uit: string): string => uit.replace(/(.{4})(?=.)/g, "$1-");

export function TripDetailScreen({ route, navigation }: TripDetailProps) {
  const { tripId } = route.params;
  const { colors } = useTheme();
  // Android draws under the button bar: keep the last item (e.g. "Add CMR / aviz photo") above it.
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
      setOfflineSince(since);
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [driver.id, tripId]);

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
      setSaveError(errorMessage(caught));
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
      setSaveError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  if (trip === undefined) return error ? <ErrorView message={error} onRetry={() => void load()} /> : <LoadingView label="Loading the trip..." />;
  if (trip === null) return <ErrorView message="This trip is no longer assigned to you." onRetry={() => navigation.goBack()} />;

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
        <Text accessibilityRole="header" style={[styles.route, { color: colors.text }]}>
          {tripTitle(trip)}
        </Text>
        <Text style={[styles.client, { color: colors.textMuted }]}>{trip.clientName}</Text>
        {trip.documentCount > 0 ? <Text style={[styles.client, { color: colors.textMuted }]}>{photosSent(trip.documentCount)}</Text> : null}
        <Text style={[styles.plate, { color: colors.text, borderColor: colors.text }]} accessibilityLabel={`Truck ${trip.plate}`}>
          {trip.plate}
        </Text>
      </View>

      {offlineSince ? <Banner tone="warning" title="No internet" message={offlineMessage(offlineSince)} /> : null}
      {saveError ? <Banner tone="danger" title="Not saved" message={saveError} /> : null}

      {state === "papers" ? (
        <Notice icon="paper-plane-outline" title="Papers sent, waiting for the office" text="The office reads your photos and sends the declaration. The UIT code appears here by itself." />
      ) : null}

      {state === "waiting" ? (
        <Notice icon="hourglass-outline" title="Waiting for the office" text="The UIT code appears here as soon as ANAF issues it." />
      ) : null}

      {state === "noUit" ? (
        <Notice
          icon="checkmark-circle-outline"
          title="No UIT needed for this load"
          text={`${trip.declarationNeeded?.reason ?? "Below 500 kg and 10,000 lei"}. You can drive; tap Delivered at unloading.`}
          tone="success"
        />
      ) : null}

      {(state === "declared" || state === "expired") && trip.uit && trip.uitStartDate && trip.uitValidityDays ? (
        <View style={[styles.uitBlock, { backgroundColor: colors.accent }]}>
          <Text style={[styles.uitLabel, { color: colors.onAccent }]}>UIT code · Simulated ANAF</Text>
          <Text selectable style={[styles.uitCode, { color: colors.onAccent }]} accessibilityLabel={`UIT ${trip.uit.split("").join(" ")}`}>
            {groupUit(trip.uit)}
          </Text>
          {/* White quiet zone: scanners need contrast around the code, not road-sign yellow. */}
          <View style={styles.qr} accessibilityRole="image" accessibilityLabel="QR code of the UIT">
            <QRCode value={trip.uit} size={QR_SIZE} backgroundColor={qrColors.background} color={qrColors.foreground} quietZone={spacing.md} />
          </View>
          <UitCountdown startDate={trip.uitStartDate} validityDays={trip.uitValidityDays} />
        </View>
      ) : null}

      {state === "expired" ? (
        <Notice icon="call-outline" title="Call the office" text="This UIT has expired. Do not drive on until the office declares the trip again." tone="danger" />
      ) : null}

      {state === "declared" && trip.truckChange ? (
        <Notice
          icon="swap-horizontal"
          title="Truck change sent, waiting for the office"
          text={`New truck ${trip.truckChange.plate}. The office tells ANAF; the UIT stays valid. Delivered unlocks once the office has approved or refused the change.`}
        />
      ) : null}

      {(state === "declared" || state === "noUit") && !confirming && newPlate === null ? (
        <>
          {canDeliver(trip) ? <AppButton label="Delivered" icon="checkmark-done" onPress={() => setConfirming(true)} style={styles.bigButton} /> : null}
          {state !== "declared" || trip.truckChange ? null : (
            <AppButton label="Truck changed" icon="swap-horizontal" variant="secondary" accessibilityHint="Tell the office you drive another truck" onPress={() => setNewPlate("")} />
          )}
        </>
      ) : null}

      {state === "declared" && newPlate !== null ? (
        <View style={[styles.confirm, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <AppTextField label="New truck plate" autoFocus value={newPlate} onChangeText={setNewPlate} autoCapitalize="characters" autoCorrect={false} maxLength={30} placeholder="CJ34XYZ" editable={!saving} />
          <AppButton label="Send to the office" icon="paper-plane" loading={saving} disabled={!isPlate(newPlate)} onPress={() => void sendTruckChange(newPlate)} style={styles.bigButton} />
          <AppButton label="Cancel" variant="secondary" disabled={saving} onPress={() => setNewPlate(null)} />
        </View>
      ) : null}

      {canDeliver(trip) && confirming ? (
        <View style={[styles.confirm, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.confirmText, { color: colors.text }]}>Goods handed over to {trip.clientName}?</Text>
          <AppButton label="Yes, delivered" icon="checkmark-done" loading={saving} onPress={() => void deliver()} style={styles.bigButton} />
          <AppButton label="Cancel" variant="secondary" disabled={saving} onPress={() => setConfirming(false)} />
        </View>
      ) : null}

      {state === "delivered" ? (
        <Notice icon="cube" title="Delivered" text="Waiting for the office to close the trip." tone="success" />
      ) : null}

      {state === "closed" ? <Notice icon="lock-closed" title="Trip closed by the office" text="Nothing more to do for this trip." /> : null}

      {state !== "closed" && !confirming && newPlate === null ? (
        <AppButton
          label={state === "papers" ? "Add photos" : "Add CMR / aviz photo"}
          icon="camera"
          variant="ghost"
          onPress={() => navigation.navigate("SendPapers", { plate: null, tripId: trip.id, withInvoice: state === "papers" })}
        />
      ) : null}
    </ScrollView>
  );
}

function Notice({ icon, title, text, tone = "neutral" }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; tone?: "neutral" | "success" | "danger" }) {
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.lg, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center", flexGrow: 1 },
  head: { gap: spacing.sm },
  route: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.heading + 4, lineHeight: lineHeight.heading + 4, textTransform: "uppercase" },
  client: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
  plate: { alignSelf: "flex-start", fontFamily: fontFamily.condensedBold, fontSize: fontSize.title, letterSpacing: 1.5, borderWidth: 2, borderRadius: 4, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  uitBlock: { borderRadius: radius.md, padding: spacing.lg, gap: spacing.md, alignItems: "stretch" },
  uitLabel: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.body, letterSpacing: 1.2, textTransform: "uppercase" },
  // 30 px keeps "XXXX-XXXX-XXXX-XXXX" on one line down to 360 dp phones (34 px wrapped at 375).
  uitCode: { fontFamily: fontFamily.condensedBold, fontSize: 30, lineHeight: 36, letterSpacing: 1 },
  qr: { alignSelf: "center", backgroundColor: qrColors.background, borderRadius: radius.sm, overflow: "hidden" },
  bigButton: { minHeight: 64 },
  confirm: { borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.md },
  confirmText: { fontFamily: fontFamily.semibold, fontSize: fontSize.title, lineHeight: lineHeight.title },
  notice: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, alignItems: "flex-start" },
  noticeText: { flex: 1, gap: spacing.xs },
  noticeTitle: { fontFamily: fontFamily.condensedBold, fontSize: fontSize.title, lineHeight: lineHeight.title, textTransform: "uppercase" },
  noticeBody: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
