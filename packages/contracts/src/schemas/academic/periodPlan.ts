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

/** A school week, in the unit breaks are counted in. */
export const SCHOOL_WEEK = 5;

function isSchoolDay(date: string): boolean {
  return isoWeekday(date) <= SCHOOL_WEEK;
}

/** Mondays to Fridays from one date to another, both included. */
function countSchoolDays(from: string, to: string): number {
  const days = daysBetween(from, to) + 1;
  if (days <= 0) return 0;
  let count = Math.floor(days / 7) * SCHOOL_WEEK;
  for (let rest = days % 7; rest > 0; rest--) {
    if (isSchoolDay(addDays(to, 1 - rest))) count++;
  }
  return count;
}

/** The `count`-th school day from a date on; the date itself counts. */
function nthSchoolDay(from: string, count: number): string {
  let date = from;
  for (let left = count; ; date = addDays(date, 1)) {
    if (isSchoolDay(date) && --left <= 0) return date;
  }
}

/**
 * How long the break between two periods is, in school days: weekends do not count, so a term that
 * ends on a Friday and a next one that starts on a Monday two weeks later have a break of 10.
 */
export function breakLength(before: Pick<Dates, "ends_on">, after: Pick<Dates, "starts_on">): number {
  return countSchoolDays(addDays(before.ends_on, 1), addDays(after.starts_on, -1));
}

/** A weekend alone is not a vacation. */
export function hasBreak(before: Dates, after: Dates): boolean {
  return breakLength(before, after) > 0;
}

/** The day school starts again after a break; the opposite of `breakLength`. */
export function startAfterBreak(endsOn: string, schoolDays: number): string {
  return nthSchoolDay(addDays(endsOn, 1), schoolDays + 1);
}

/** The last school day that leaves a break of this length before a date. */
function endBeforeBreak(startsOn: string, schoolDays: number): string {
  let date = addDays(startsOn, -1);
  for (let left = schoolDays + 1; ; date = addDays(date, -1)) {
    if (isSchoolDay(date) && --left <= 0) return date;
  }
}

const MAX_YEAR_DAYS = 3 * 366;

/** Terms of three weeks or more end on a Friday; shorter ones would change too much. */
const ROUND_FROM = 3 * SCHOOL_WEEK;

function nearestFriday(date: string): string {
  const weekday = isoWeekday(date);
  return addDays(date, weekday <= 2
    ? -weekday - 2
    : 5 - weekday);
}

/**
 * Suggests dates for `count` periods that share the teaching time evenly, with a break of its own
 * (in school days) after each but the last. Empty when the year is too short for them.
 */
export function planPeriods(year: Dates, count: number, breaks: number[]): Dates[] {
  // While a year is being typed its dates can be centuries apart.
  if (daysBetween(year.starts_on, year.ends_on) > MAX_YEAR_DAYS) return [];
  const breakAfter = (index: number) => breaks[index] ?? 0;
  const periods: Dates[] = [];
  let startsOn = year.starts_on;
  for (let index = 0; index < count; index++) {
    let pauses = 0;
    for (let later = index; later < count - 1; later++) pauses += breakAfter(later);
    const share = Math.floor((countSchoolDays(startsOn, year.ends_on) - pauses) / (count - index));
    if (share < SCHOOL_WEEK) return [];
    if (index === count - 1) {
      periods.push({ starts_on: startsOn, ends_on: year.ends_on });
      break;
    }
    const last = nthSchoolDay(startsOn, share);
    const endsOn = share >= ROUND_FROM
      ? nearestFriday(last)
      : last;
    periods.push({ starts_on: startsOn, ends_on: endsOn });
    startsOn = startAfterBreak(endsOn, breakAfter(index));
  }
  return periods;
}

/**
 * Finds room for one more period in a year, for example where one was deleted: the longest free
 * stretch, with the usual break on both sides when it fits. Null when there is no free week.
 */
export function findRoomForPeriod(year: Dates, periods: Dates[], usualBreak: number): Dates | null {
  for (const pause of new Set([
    usualBreak,
    Math.min(usualBreak, SCHOOL_WEEK),
    0,
  ])) {
    let best: Dates | null = null;
    for (let index = 0; index <= periods.length; index++) {
      const before = periods[index - 1];
      const after = periods[index];
      const room = {
        starts_on: before
          ? startAfterBreak(before.ends_on, pause)
          : year.starts_on,
        ends_on: after
          ? endBeforeBreak(after.starts_on, pause)
          : year.ends_on,
      };
      const days = countSchoolDays(room.starts_on, room.ends_on);
      if (days >= SCHOOL_WEEK && (!best || days > countSchoolDays(best.starts_on, best.ends_on))) best = room;
    }
    if (best) return best;
  }
  return null;
}
