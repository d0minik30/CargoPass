/**
 * utils/uitValidity.ts
 *
 * What: how many days a UIT has left, from its declared start date and validity.
 * Why:  the driver's trip and the operator's shipment detail show the same countdown.
 *       A UIT is valid `validityDays` calendar days counting the start day (5 or 15).
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/** `startDate` is "YYYY-MM-DD" (a full ISO string also works: only the date counts). */
export function uitValidity(startDate: string, validityDays: number, now: Date = new Date()) {
  const [year, month, day] = startDate.slice(0, 10).split("-").map(Number);
  const start = new Date(year, month - 1, day); // local midnight of the start day
  const lastValidDay = new Date(year, month - 1, day + validityDays - 1);
  const end = new Date(year, month - 1, day + validityDays); // midnight after the last valid day
  const daysLeft = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY_MS));
  return { daysLeft, expired: daysLeft === 0, notStarted: now < start, lastValidDay };
}
