/**
 * app/services/notificationTaps.ts
 *
 * What: a tap on one of our notifications (an expiry reminder or a trip update) opens that trip,
 *       also when the tap started the app. Only for the driver it was meant for.
 * Why:  the reminder says "your UIT expires tonight": the driver should land on that UIT, not the list.
 */
import { createNavigationContainerRef } from "@react-navigation/native";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { Platform } from "react-native";
import type { DriverStackParamList } from "../../navigation/types";

/** The driver side's navigation, for opening a trip from outside a screen. */
export const driverNavigation = createNavigationContainerRef<DriverStackParamList>();

/** Each tap is handled once (the hook gives the last response again on every render). */
const handled = new Set<string>();

// The web presentation has no notifications; Platform.OS never changes, so the hook order is stable.
const useLastResponse = Platform.OS === "web" ? () => null : Notifications.useLastNotificationResponse;

export function useOpenTripFromNotification(driverId: string | null): void {
  const response = useLastResponse();
  useEffect(() => {
    if (!response || !driverId) return;
    const key = `${response.notification.request.identifier}@${response.notification.date}`;
    const data = response.notification.request.content.data as { tripId?: unknown; driverId?: unknown } | undefined;
    if (handled.has(key) || typeof data?.tripId !== "string" || data.driverId !== driverId) return;
    handled.add(key);
    const tripId = data.tripId;
    // A tap that started the app arrives before the screens are ready: try again for a moment.
    let tries = 0;
    const open = () => {
      if (driverNavigation.isReady()) return driverNavigation.navigate("TripDetail", { tripId });
      if (++tries < 30) timer = setTimeout(open, 100);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    open();
    return () => clearTimeout(timer);
  }, [response, driverId]);
}
