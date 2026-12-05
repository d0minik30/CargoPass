/**
 * app/services/expiryReminders.ts
 *
 * What: which UIT expiry reminders the phone should have, from the driver's trips: at 08:00 when
 *       2 days are left, and at 08:00 on the last valid day (the countdown's amber and red).
 * Why:  driving on an expired UIT is a 20,000-100,000 lei fine; the reminder reaches a driver
 *       whose app is closed. Pure (no Expo) so it runs under `node --test`;
 *       app/services/expiryNotifications.ts schedules what this returns.
 */
import type { DriverTrip } from "../../types";
import { uitValidity } from "../../utils/uitValidity.ts";

export interface Reminder {
  /** Stable per trip and moment, so the same plan is never scheduled twice. */
  id: string;
  at: Date;
  title: string;
  body: string;
}

const REMIND_HOUR = 8;

export function planReminders(trips: DriverTrip[], now: Date = new Date()): Reminder[] {
  const plan: Reminder[] = [];
  for (const trip of trips) {
    if (trip.status !== "declared" || !trip.uitStartDate || !trip.uitValidityDays) continue;
    const { lastValidDay } = uitValidity(trip.uitStartDate, trip.uitValidityDays, now);
    const day = (offset: number) => new Date(lastValidDay.getFullYear(), lastValidDay.getMonth(), lastValidDay.getDate() + offset, REMIND_HOUR);
    const route = `${trip.routeFrom} → ${trip.routeTo}`;
    const candidates: Reminder[] = [
      { id: `uit-${trip.id}-2days`, at: day(-1), title: "UIT expires in 2 days", body: `The UIT for ${route} expires in 2 days (truck ${trip.plate}).` },
      { id: `uit-${trip.id}-last`, at: day(0), title: "UIT expires tonight", body: `The UIT for ${route} expires tonight. Deliver today or call the office.` },
    ];
    plan.push(...candidates.filter((r) => r.at > now));
  }
  return plan;
}
