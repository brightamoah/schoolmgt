import { z } from "zod";
import { addDays, daysBetween } from "../attendance/rules";

/** Pure date and time rules shared by the service, the portal and their tests. */

/** `HH:MM`, 24-hour. */
export const clockTimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use a time such as 08:30.");

/** ISO weekday of a date: 1 = Monday, 7 = Sunday. */
export function isoWeekday(isoDate: string): number {
  return new Date(`${isoDate}T00:00:00Z`).getUTCDay() || 7;
}

/** The Monday of the week a date belongs to. */
export function weekStart(isoDate: string): string {
  return addDays(isoDate, 1 - isoWeekday(isoDate));
}

export function timesOverlap(
  a: { starts_at: string; ends_at: string },
  b: { starts_at: string; ends_at: string },
): boolean {
  return a.starts_at < b.ends_at && b.starts_at < a.ends_at;
}

export type SlotProblem = { index: number; reason: "order" | "overlap" };

/** Slots that end before they start, or overlap an earlier one. */
export function slotProblems(slots: readonly { starts_at: string; ends_at: string }[]): SlotProblem[] {
  return slots.flatMap((slot, index): SlotProblem[] => {
    if (slot.ends_at <= slot.starts_at) {
      return [
        { index, reason: "order" },
      ];
    }
    return slots.slice(0, index).some(other => timesOverlap(slot, other))
      ? [
          { index, reason: "overlap" },
        ]
      : [];
  });
}

type Repeating = { starts_on: string; ends_on: string; repeat_until: string | null };
export type Occurrence<T> = { activity: T; starts_on: string; ends_on: string };

/** Every time an activity happens between two dates (both included), weekly repeats expanded. */
export function activityOccurrences<T extends Repeating>(
  items: readonly T[],
  from: string,
  to: string,
): Occurrence<T>[] {
  const result: Occurrence<T>[] = [];
  for (const activity of items) {
    const length = daysBetween(activity.starts_on, activity.ends_on);
    const last = activity.repeat_until ?? activity.starts_on;
    // Jump close to the range instead of walking there from the first week.
    const skipped = Math.max(0, Math.floor((daysBetween(activity.starts_on, from) - length) / 7));
    let startsOn = activity.repeat_until
      ? addDays(activity.starts_on, skipped * 7)
      : activity.starts_on;
    while (startsOn <= last && startsOn <= to) {
      const endsOn = addDays(startsOn, length);
      if (endsOn >= from) result.push({ activity, starts_on: startsOn, ends_on: endsOn });
      startsOn = addDays(startsOn, 7);
    }
  }
  return result.sort((a, b) => a.starts_on.localeCompare(b.starts_on));
}
