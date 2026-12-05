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
import { StatusBadge } from "../../components/StatusBadge";
import { UitCountdown } from "../../components/UitCountdown";
import type { MyTripsProps } from "../../navigation/types";
import { useCurrentDriver, useDriver } from "../services/DriverContext";
import { errorMessage } from "../../services/apiClient";
import { loadMyTrips, offlineMessage } from "../services/driver";
import { syncExpiryReminders } from "../services/expiryNotifications";
import { usePoll } from "../../services/usePoll";
import { useTheme } from "../../theme/ThemeContext";
import { MIN_TOUCH_SIZE, fontFamily, fontSize, iconSize, lineHeight, pressed as pressedStyle, radius, spacing } from "../../theme/tokens";
import type { DriverTrip } from "../../types";
import { TRIP_ORDER, tripState, tripTitle } from "./tripState";

/** Phone width, also inside the narrow pane of the web presentation. */
export const DRIVER_MAX_WIDTH = 480;

export function MyTripsScreen({ navigation }: MyTripsProps) {
  const { colors } = useTheme();
  // Android draws under the button bar: keep the last item (e.g. "Add CMR / aviz photo") above it.
  const { bottom } = useSafeAreaInsets();
  const { forget } = useDriver();
  const driver = useCurrentDriver();
  const [trips, setTrips] = useState<DriverTrip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offlineSince, setOfflineSince] = useState<string | null>(null); // set = showing the saved copy
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { trips: list, offlineSince: since } = await loadMyTrips(driver.id);
      setTrips(list.sort((a, b) => TRIP_ORDER[tripState(a)] - TRIP_ORDER[tripState(b)]));
      void syncExpiryReminders(list); // reschedules only when the trips' UITs changed
      setOfflineSince(since);
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [driver.id]);

  // On focus and every 3 s: the office's changes (new UIT, closed) show up with no pull to refresh.
  usePoll(load);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: driver.name,
      headerRight: () => <AppButton label="Not you?" icon="swap-horizontal" variant="ghost" accessibilityHint="Pick another driver" onPress={() => void forget()} />,
    });
  }, [navigation, forget, driver.name]);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // shortcut: a saved driver the server no longer knows (DB reset) shows the error until "Not you?"; auto-forget on 404 if it bites in the demo.
  if (error && !trips) return <ErrorView message={error} onRetry={() => void load()} />;
  if (!trips) return <LoadingView label="Loading your trips..." />;

  return (
    <FlatList
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.list, { paddingBottom: spacing.lg + bottom }]}
      data={trips}
      keyExtractor={(trip) => trip.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {offlineSince ? <Banner tone="warning" title="No internet" message={offlineMessage(offlineSince)} /> : null}
          <AppButton
            label="Send papers"
            icon="camera"
            accessibilityHint="Photograph the CMR, invoice and aviz for the office"
            onPress={() => navigation.navigate("SendPapers", { plate: trips.find((t) => t.plate)?.plate ?? null })}
          />
        </View>
      }
      ListEmptyComponent={<EmptyView icon="car-outline" title="No trips yet" hint="The office assigns trips to you. Pull down to check again." />}
      renderItem={({ item }) => <TripCard trip={item} onPress={() => navigation.navigate("TripDetail", { tripId: item.id })} />}
    />
  );
}

function TripCard({ trip, onPress }: { trip: DriverTrip; onPress: () => void }) {
  const { colors } = useTheme();
  const state = tripState(trip);
  const done = state === "delivered" || state === "closed";

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${tripTitle(trip)}, ${trip.clientName}, truck ${trip.plate}`}
      accessibilityHint="Opens the trip"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: done ? 0.75 : 1 },
        pressed && { transform: [{ scale: pressedStyle.scale }] },
      ]}
    >
      <View style={styles.cardTop}>
        <StatusBadge status={state} />
        <Text style={[styles.plate, { color: colors.text, borderColor: colors.text }]}>{trip.plate}</Text>
      </View>
      <View style={styles.routeRow}>
        <Text style={[styles.route, { color: colors.text }]} numberOfLines={2}>
          {tripTitle(trip)}
        </Text>
        <Ionicons name="chevron-forward" size={iconSize.md} color={colors.textMuted} />
      </View>
      <Text style={[styles.client, { color: colors.textMuted }]}>{trip.clientName}</Text>
      {trip.documentCount > 0 ? <Text style={[styles.client, { color: colors.textMuted }]}>{photosSent(trip.documentCount)}</Text> : null}
      {trip.truckChange ? <Text style={[styles.client, { color: colors.textMuted }]}>Truck change to {trip.truckChange.plate} sent</Text> : null}
      {state === "noUit" && trip.declarationNeeded ? (
        <Text style={[styles.client, { color: colors.textMuted }]}>{trip.declarationNeeded.reason}</Text>
      ) : null}
      {state === "declared" && trip.uitStartDate && trip.uitValidityDays ? (
        <UitCountdown startDate={trip.uitStartDate} validityDays={trip.uitValidityDays} />
      ) : null}
    </Pressable>
  );
}

export const photosSent = (n: number) => (n === 1 ? "1 photo sent" : `${n} photos sent`);

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md, width: "100%", maxWidth: DRIVER_MAX_WIDTH, alignSelf: "center", flexGrow: 1 },
  card: { minHeight: MIN_TOUCH_SIZE, borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  header: { gap: spacing.md },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  plate: { fontFamily: fontFamily.mono, fontSize: fontSize.body, letterSpacing: 0, borderWidth: 1.5, borderRadius: 4, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  // Normal case (capitals only for short labels and buttons): long routes stay on one line in Overpass.
  route: { flex: 1, fontFamily: fontFamily.condensedBold, fontSize: fontSize.title + 4, lineHeight: lineHeight.title + 4 },
  client: { fontFamily: fontFamily.medium, fontSize: fontSize.body, lineHeight: lineHeight.body },
});
