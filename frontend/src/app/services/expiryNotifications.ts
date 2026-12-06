/**
 * app/services/expiryNotifications.ts
 *
 * What: keeps the phone's scheduled UIT expiry reminders in step with the driver's trips
 *       (plan in app/services/expiryReminders.ts), and shows a notification when the office changes
 *       a trip (app/services/tripUpdates.ts: UIT arrived, truck change answered, closed). Each
 *       carries its trip and driver, so a tap opens that trip (app/services/notificationTaps.ts).
 *       Local notifications only: no server; updates come from the 3 s check of the trip list, so
 *       they show while the app is open or in the background, not after it was swiped away.
 * Why:  the driver hears about an expiring UIT even with the app closed, and sees the UIT arrive.
 *       Reminders are a nice-to-have on top of the countdown, so a failure here never blocks a screen.
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { DriverTrip } from "../../types";
import { planReminders } from "./expiryReminders";
import { tripUpdates } from "./tripUpdates";
import type { Strings } from "../i18n/strings";

const CHANNEL = "uit-expiry";
const UPDATES_CHANNEL = "trip-updates";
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
async function makeChannel(id = CHANNEL, name = "UIT expiry"): Promise<boolean> {
  try {
    await Notifications.setNotificationChannelAsync(id, { name, importance: Notifications.AndroidImportance.HIGH });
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
export async function syncExpiryReminders(trips: DriverTrip[], s: Strings, driverId: string): Promise<void> {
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
        content: { title: r.title, body: r.body, data: { tripId: r.tripId, driverId } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, ...(channel ? { channelId: CHANNEL } : {}) },
      });
    }
  } catch {
    // Reminders are extra: the countdown still shows. Tried again when the trips change.
  }
}

/** The trips at the last check, per driver: the next check compares against them. */
let seen: { driverId: string; trips: DriverTrip[] } | null = null;
let updatesChannel: Promise<boolean> | null = null;

/**
 * After each check of the trip list: one notification per change the office made since the last
 * check. The first check after start only remembers the list, and asks for the permission then
 * (Android 13+ shows the prompt once a channel exists), so it never pops up at the UIT moment.
 */
// shortcut: no server push; updates come from the app's own 3 s check (GAPS, Aron's section).
export async function notifyTripUpdates(trips: DriverTrip[], s: Strings, driverId: string): Promise<void> {
  if (Platform.OS === "web") return; // the presentation's driver pane shows the change on screen
  const previous = seen?.driverId === driverId ? seen.trips : null;
  seen = { driverId, trips };
  try {
    updatesChannel ??= Platform.OS === "android" ? makeChannel(UPDATES_CHANNEL, s.updates.channel) : Promise.resolve(false);
    const channel = await updatesChannel;
    if (previous === null) return void (await allowed());
    const updates = tripUpdates(previous, trips, s);
    if (updates.length === 0 || !(await Notifications.getPermissionsAsync()).granted) return;
    for (const u of updates) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${u.id}-${Date.now()}`,
        content: { title: u.title, body: u.body, data: { tripId: u.tripId, driverId } },
        trigger: channel ? { channelId: UPDATES_CHANNEL } : null, // now
      });
    }
  } catch {
    // Updates are extra: the trip list shows the change anyway.
  }
}

/** Log out: the next driver on this phone gets none of these reminders. */
export async function cancelExpiryReminders(): Promise<void> {
  if (Platform.OS === "web") return;
  scheduled = "";
  seen = null;
  await cancelOurs().catch(() => undefined);
}
