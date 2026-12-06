/**
 * app/screens/MyTripsScreen.tsx
 *
 * What: the driver's assigned trips, active first: route, client, plate, status
 *       and the UIT countdown. Tapping a trip opens it.
 * Why:  used in a truck cab: big text, one tap per trip, nothing else on screen.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useLayoutEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppButton } from "../../components/AppButton";
import { Banner, EmptyView, ErrorView, LoadingView } from "../../components/StateViews";
import { Plate } from "../../components/Plate";
import { RouteLine } from "../../components/RouteLine";
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { MyTripsProps } from "../../navigation/types";
import { useCurrentDriver, useDriver } from "../services/DriverContext";
import { ApiError } from "../../services/apiClient";
import { driverError } from "../i18n/driverErrors";
import { loadMyTrips, offlineMessage } from "../services/driver";
import { notifyTripUpdates, syncExpiryReminders } from "../services/expiryNotifications";
import { LanguageSwitch, useStrings } from "../../i18n/LanguageContext";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, pressed as pressedStyle, radius, spacing } from "../../theme/tokens";
import type { DriverTrip } from "../../types";
import { TRIP_ORDER, noUitReason, onTheRoad, tripState, tripTitle } from "./tripState";

/** Phone width, also inside the narrow pane of the web presentation. */
export const DRIVER_MAX_WIDTH = 480;

export function MyTripsScreen({ navigation }: MyTripsProps) {
  const { colors } = useTheme();
  const s = useStrings();
  // Android draws under the button bar: keep the last item (e.g. "Add CMR photo") above it.
  const { bottom } = useSafeAreaInsets();
  const { logOut, refreshMe } = useDriver();
  const driver = useCurrentDriver();
  const [trips, setTrips] = useState<DriverTrip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offlineSince, setOfflineSince] = useState<string | null>(null); // set = showing the saved copy
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      void refreshMe(); // the office may have changed this driver's truck plate (or name)
      const { trips: list, offlineSince: since } = await loadMyTrips(driver.id);
      setTrips(list.sort((a, b) => TRIP_ORDER[tripState(a)] - TRIP_ORDER[tripState(b)]));
      void syncExpiryReminders(list, s, driver.id); // reschedules only when the trips' UITs (or the language) changed
      if (since === null) void notifyTripUpdates(list, s, driver.id); // a notification per change the office made
      setOfflineSince(since);
      setError(null);
    } catch (caught) {
      // The server no longer knows this driver (removed, or a new database): back to the login.
      if (caught instanceof ApiError && caught.status === 404) return void logOut();
      setError(driverError(caught, s));
    }
  }, [driver.id, s, logOut, refreshMe]);

  // On focus and every 3 s: the office's changes (new UIT, closed) show up with no pull to refresh.
  usePoll(load);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: driver.name,
      headerRight: () => <AppButton label={s.trips.logOut} icon="log-out-outline" variant="ghost" accessibilityHint={s.trips.logOutHint} onPress={() => void logOut()} />,
    });
  }, [navigation, logOut, driver.name, s]);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (error && !trips) return <ErrorView message={error} onRetry={() => void load()} />;
  if (!trips) return <LoadingView label={s.trips.loading} />;
  // One load at a time: Send papers waits until the trip on the road is delivered (the server refuses it too).
  const busy = trips.some(onTheRoad);

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.list, { paddingBottom: spacing.lg + bottom }]}
      data={trips}
      keyExtractor={(trip) => trip.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {/* Here, not in the header: the header keeps its room for the driver's name. The office's plate for this driver, kept in sync. */}
          <View style={styles.langRow}>
            {driver.plate ? <Plate plate={driver.plate} size="sm" accessibilityLabel={s.trips.yourTruck(driver.plate)} /> : <View />}
            <LanguageSwitch />
          </View>
          {offlineSince ? <Banner tone="warning" title={s.common.noInternet} message={offlineMessage(offlineSince, s)} /> : null}
          <AppButton
            label={s.papers.title}
            icon="camera"
            accessibilityHint={busy ? s.trips.finishTripFirst : s.trips.sendPapersHint}
            size="large"
            disabled={busy}
            onPress={() => navigation.navigate("SendPapers", { plate: driver.plate || trips.find((t) => t.plate)?.plate || null })}
          />
          {busy ? <Text style={[styles.busyHint, { color: colors.textMuted }]}>{s.trips.finishTripFirst}</Text> : null}
        </View>
      }
      ListEmptyComponent={<EmptyView icon="car-outline" title={s.trips.emptyTitle} hint={s.trips.emptyHint} />}
      renderItem={({ item }) => <TripCard trip={item} onPress={() => navigation.navigate("TripDetail", { tripId: item.id })} />}
    />
  );
}

function TripCard({ trip, onPress }: { trip: DriverTrip; onPress: () => void }) {
  const { colors } = useTheme();
  const s = useStrings();
  const title = tripTitle(trip, s.trips.papersTitle);
  const state = tripState(trip);
  const done = state === "delivered" || state === "closed";

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={s.trips.cardLabel(title, trip.clientName, trip.plate)}
      accessibilityHint={s.trips.opensTrip}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: done ? 0.75 : 1 },
        pressed && { transform: [{ scale: pressedStyle.scale }] },
      ]}
    >
      <View style={styles.cardTop}>
        <StatusBadge status={state} />
        <Plate plate={trip.plate} size="sm" />
      </View>
      <View style={styles.routeRow}>
        {state !== "papers" && trip.routeTo ? (
          <View style={styles.routeLine}><RouteLine from={trip.routeFrom} to={trip.routeTo} /></View>
        ) : (
          <Text style={[styles.route, { color: colors.text }]} numberOfLines={2}>
            {title}
          </Text>
        )}
        <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
      </View>
      <Text style={[styles.client, { color: colors.textMuted }]}>{trip.clientName}</Text>
      {trip.documentCount > 0 ? <Text style={[styles.client, { color: colors.textMuted }]}>{s.trips.photosSent(trip.documentCount)}</Text> : null}
      {trip.truckChange ? <Text style={[styles.client, { color: colors.textMuted }]}>{s.trips.truckChangeSent(trip.truckChange.plate)}</Text> : null}
      {state === "noUit" && trip.declarationNeeded ? (
        <Text style={[styles.client, { color: colors.textMuted }]}>{noUitReason(trip, s)}</Text>
      ) : null}
      {state === "declared" && trip.uitStartDate && trip.uitValidityDays ? (
        <UitCountdown startDate={trip.uitStartDate} validityDays={trip.uitValidityDays} />
      ) : null}
    </Pressable>
  );
}


const styles = StyleSheet.create({
  langRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: -spacing.sm },
  list: { padding: spacing.lg, gap: spacing.md, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center", flexGrow: 1 },
  card: { minHeight: MIN_TOUCH_SIZE, borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  header: { gap: spacing.md },
  busyHint: { fontFamily: fontFamily.regular, fontSize: fontSize.body, lineHeight: lineHeight.body, marginTop: -spacing.sm },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  routeLine: { flex: 1 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  // Normal case (capitals only for short labels and buttons): long routes stay on one line in Overpass.
  route: { flex: 1, fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 4, lineHeight: lineHeight.title + 4 },
  client: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
