import type { PeriodKind, PeriodStatus } from "@athena/contracts";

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

type PeriodDetails = DateRange & { kind: PeriodKind; name: string };

/**
 * Compares the terms the year form sent with the saved ones. `unknown` lists saved terms that were
 * neither sent nor removed, because somebody else added them meanwhile.
 */
export function comparePeriods<Saved extends PeriodDetails & { id: string }, Sent extends PeriodDetails & { id?: string }>(
  saved: Saved[],
  sent: Sent[],
  removedIds: string[],
) {
  const sentById = new Map(sent.flatMap(period => (period.id
    ? [
        [period.id, period] as const,
      ]
    : [])));
  const removed = saved.filter(period => removedIds.includes(period.id) && !sentById.has(period.id));
  return {
    removed,
    unknown: saved.filter(period => !sentById.has(period.id) && !removed.includes(period)),
    /** Sent with an id the year does not have any more. */
    missing: [
      ...sentById.keys(),
    ].filter(id => !saved.some(period => period.id === id)),
    changed: saved.filter((period) => {
      const next = sentById.get(period.id);
      return next !== undefined && (next.name !== period.name
        || next.kind !== period.kind
        || next.startsOn !== period.startsOn
        || next.endsOn !== period.endsOn);
    }),
  };
}

/** True when `ids` is exactly the set of `expected` ids, each once. */
export function isExactIdSet(ids: string[], expected: string[]): boolean {
  if (ids.length !== expected.length) return false;
  const unique = new Set(ids);
  if (unique.size !== ids.length) return false;
  return expected.every(id => unique.has(id));
}
