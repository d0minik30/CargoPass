/**
 * app/services/expiryNotifications.ts
 *
 * What: keeps the phone's scheduled UIT expiry reminders in step with the driver's trips
 *       (plan in app/services/expiryReminders.ts). Local notifications only: no server, works offline.
 * Why:  the driver hears about an expiring UIT even with the app closed.
 *       Reminders are a nice-to-have on top of the countdown, so a failure here never blocks a screen.
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { DriverTrip } from "../../types";
import { planReminders } from "./expiryReminders";
import type { Strings } from "../i18n/strings";

const CHANNEL = "uit-expiry";
const OURS = "uit-"; // identifier prefix of every reminder this file schedules

// Show the reminder also while the app is open.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** The plan last scheduled: the 3 s poll reschedules only when it changes. */
let scheduled = "";

/** Our own Android channel; false where it cannot be made (Expo Go throws), then the default one is used. */
async function makeChannel(): Promise<boolean> {
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: "UIT expiry", importance: Notifications.AndroidImportance.HIGH });
    return true;
  } catch {
    return false;
  }
}

async function allowed(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !current.canAskAgain) return current.granted;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function cancelOurs(): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.identifier.startsWith(OURS)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** In the driver's language: switching languages reschedules them (the texts are in the plan). */
export async function syncExpiryReminders(trips: DriverTrip[], s: Strings): Promise<void> {
  if (Platform.OS === "web") return; // the presentation's driver pane: nothing to schedule
  const plan = planReminders(trips, new Date(), s);
  const signature = JSON.stringify(plan.map((r) => [r.id, r.at.getTime(), r.body]));
  if (signature === scheduled) return;
  // Set first: a slow sync is not started twice, and a refusal or a failure is not retried every
  // 3 s; the next change to the trips tries again.
  scheduled = signature;
  try {
    // Android 13+ shows the permission prompt only once a channel exists.
    const channel = Platform.OS === "android" && (await makeChannel());
    if (plan.length > 0 && !(await allowed())) return;
    await cancelOurs();
    for (const r of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, ...(channel ? { channelId: CHANNEL } : {}) },
      });
    }
  } catch {
    // Reminders are extra: the countdown still shows. Tried again when the trips change.
  }
}

/** "Not you?": the next driver on this phone gets none of these reminders. */
export async function cancelExpiryReminders(): Promise<void> {
  if (Platform.OS === "web") return;
  scheduled = "";
  await cancelOurs().catch(() => undefined);
}
