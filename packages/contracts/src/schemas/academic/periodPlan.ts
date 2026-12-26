import { addDays, daysBetween } from "../attendance/rules";
import { isoWeekday } from "../scheduling/rules";

/** Pure rules for the terms of a year, shared by the service, the portal and their tests. */

type Dates = { starts_on: string; ends_on: string };

export function datesOverlap(a: Dates, b: Dates): boolean {
  return a.starts_on <= b.ends_on && b.starts_on <= a.ends_on;
}

export function datesWithin(inner: Dates, outer: Dates): boolean {
  return inner.starts_on >= outer.starts_on && inner.ends_on <= outer.ends_on;
}

/** Whole days between the end of one period and the start of the next. */
export function breakDays(before: Dates, after: Dates): number {
  return daysBetween(before.ends_on, after.starts_on) - 1;
}

/** A weekend alone is not a vacation. */
export function hasBreak(before: Dates, after: Dates): boolean {
  return breakDays(before, after) > 2;
}

const MIN_PERIOD_DAYS = 7;

/**
 * Suggests dates for `count` periods with a vacation between them. Periods inside the year start on
 * a Monday and end on a Friday. Empty when the year is too short for that many periods and breaks.
 */
export function planPeriods(year: Dates, count: number, breakWeeks: number): Dates[] {
  const vacation = breakWeeks * 7;
  const teaching = daysBetween(year.starts_on, year.ends_on) + 1 - vacation * (count - 1);
  if (count < 1 || teaching < count * MIN_PERIOD_DAYS) return [];

  const periods = Array.from({ length: count }, (_, index): Dates => {
    const before = index * vacation;
    return {
      starts_on: addDays(year.starts_on, before + Math.floor((index * teaching) / count)),
      ends_on: addDays(year.starts_on, before + Math.floor(((index + 1) * teaching) / count) - 1),
    };
  });
  // Moving to the nearest school day would leave nothing of very short periods.
  if (breakWeeks === 0 || teaching < count * MIN_PERIOD_DAYS * 3) return periods;

  return periods.map(period => ({
    starts_on: period.starts_on === year.starts_on
      ? period.starts_on
      : addDays(period.starts_on, (8 - isoWeekday(period.starts_on)) % 7),
    ends_on: period.ends_on === year.ends_on
      ? period.ends_on
      : addDays(period.ends_on, -((isoWeekday(period.ends_on) + 2) % 7)),
  }));
}
