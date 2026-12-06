/**
 * app/services/notificationTaps.ts
 *
 * What: a tap on one of our notifications (an expiry reminder, a trip update or a no-UIT notice)
 *       opens that trip, also when the tap started the app, and every time on a notice that stays.
 *       Only for the driver it was meant for.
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

const keyOf = (response: Notifications.NotificationResponse) => `${response.notification.request.identifier}@${response.notification.date}`;

/** The trip this tap opens, or null when it is not one of ours for this driver. */
function tripOf(response: Notifications.NotificationResponse, driverId: string): string | null {
  const data = response.notification.request.content.data as { tripId?: unknown; driverId?: unknown } | undefined;
  return typeof data?.tripId === "string" && data.driverId === driverId ? data.tripId : null;
}

export function useOpenTripFromNotification(driverId: string | null): void {
  const response = useLastResponse();

  // A no-UIT notice stays after a tap, and the hook below ignores a second tap on the same
  // notification: every tap while the app runs comes through here (and is marked handled for it).
  useEffect(() => {
    if (Platform.OS === "web" || !driverId) return;
    const subscription = Notifications.addNotificationResponseReceivedListener((tap) => {
      const tripId = tripOf(tap, driverId);
      if (!tripId) return;
      handled.add(keyOf(tap));
      if (driverNavigation.isReady()) driverNavigation.navigate("TripDetail", { tripId });
    });
    return () => subscription.remove();
  }, [driverId]);

  // The tap that started the app (before the listener existed).
  useEffect(() => {
    if (!response || !driverId) return;
    const key = keyOf(response);
    const tripId = tripOf(response, driverId);
    if (handled.has(key) || !tripId) return;
    handled.add(key);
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
