import type { PeriodStatus } from "@athena/contracts";

type DateRange = { startsOn: string; endsOn: string };

/** True when two inclusive ISO date ranges share at least one day. */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  return a.startsOn <= b.endsOn && b.startsOn <= a.endsOn;
}

/** True when `inner` lies completely inside `outer` (inclusive). */
export function rangeWithin(inner: DateRange, outer: DateRange): boolean {
  return inner.startsOn >= outer.startsOn && inner.endsOn <= outer.endsOn;
}

/** Planned → active → closed. Closed is final and nothing goes back. */
export function isAllowedStatusChange(from: PeriodStatus, to: PeriodStatus): boolean {
  return (from === "planned" && to === "active") || (from === "active" && to === "closed");
}

export type PeriodPlacementProblem<T> = { code: "PERIOD_OUTSIDE_YEAR" } | { code: "PERIOD_OVERLAP"; other: T };

/**
 * Checks that a period lies inside its year and does not overlap the year's other periods; says
 * which one it overlaps. `others` must not contain the period being edited.
 */
export function periodPlacementProblem<T extends DateRange>(
  year: DateRange,
  others: T[],
  candidate: DateRange,
): PeriodPlacementProblem<T> | null {
  if (!rangeWithin(candidate, year)) return { code: "PERIOD_OUTSIDE_YEAR" };
  const other = others.find(item => rangesOverlap(item, candidate));
  return other
    ? { code: "PERIOD_OVERLAP", other }
    : null;
}

/** The periods that would no longer lie inside the (new) year dates. */
export function periodsOutsideYear<T extends DateRange>(year: DateRange, periods: T[]): T[] {
  return periods.filter(period => !rangeWithin(period, year));
}

/** True when `ids` is exactly the set of `expected` ids, each once. */
export function isExactIdSet(ids: string[], expected: string[]): boolean {
  if (ids.length !== expected.length) return false;
  const unique = new Set(ids);
  if (unique.size !== ids.length) return false;
  return expected.every(id => unique.has(id));
}
