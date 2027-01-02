import type { PeriodKind } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import {
  deletePlannedPeriod,
  insertPeriods,
  listPeriodUses,
  listYearPeriods,
  setAsidePeriodSequences,
  updatePeriod,
} from "../queries/academic/periods";
import { comparePeriods, periodPlacementProblem } from "./calendarRules";
import { academicErrors, conflict } from "./errors";

/**
 * Throws 409 `PERIOD_OUTSIDE_YEAR` / `PERIOD_OVERLAP` when a period does not fit its year.
 * Call with the year row locked so concurrent edits cannot slip in an overlap.
 */
export async function assertPeriodFits(
  db: DbClient,
  tenantId: string,
  year: { id: string; name: string; startsOn: string; endsOn: string },
  candidate: { startsOn: string; endsOn: string },
  excludePeriodId?: string,
): Promise<void> {
  const others = (await listYearPeriods(db, tenantId, year.id)).filter(
    period => period.id !== excludePeriodId,
  );
  const problem = periodPlacementProblem(year, others, candidate);
  if (problem?.code === "PERIOD_OUTSIDE_YEAR") {
    throw conflict(problem.code, "The period must lie between the start and end dates of its academic year.", {
      name: year.name,
      start: year.startsOn,
      end: year.endsOn,
    });
  }
  if (problem) {
    throw conflict(problem.code, "The period overlaps another period of this year. Adjust the dates.", {
      name: problem.other.name,
      start: problem.other.startsOn,
      end: problem.other.endsOn,
    });
  }
}

type PeriodInput = { id?: string | undefined; kind: PeriodKind; name: string; starts_on: string; ends_on: string };

/**
 * Saves every term of a year at once: deletes the removed ones, changes the others and adds the new
 * ones, numbered by date. Call with the year row locked and the dates already checked against it.
 */
export async function saveYearPeriods(
  db: DbClient,
  tenantId: string,
  academicYearId: string,
  input: PeriodInput[],
  removedIds: string[],
): Promise<void> {
  const sent = input.map(({ id, kind, name, starts_on: startsOn, ends_on: endsOn }) => ({
    ...(id
      ? { id }
      : {}),
    kind,
    name,
    startsOn,
    endsOn,
  }));
  const saved = await listYearPeriods(db, tenantId, academicYearId);
  const { removed, unknown, missing, changed } = comparePeriods(saved, sent, removedIds);
  if (unknown.length > 0 || missing.length > 0) {
    throw conflict("YEAR_CHANGED", "Somebody else changed the terms of this year. Load it again first.");
  }
  const closed = changed.find(period => period.status === "closed");
  if (closed) throw conflict("PERIOD_CLOSED", "This period is closed and can no longer be changed.");

  for (const period of removed) {
    if (period.status !== "planned") throw academicErrors.periodStarted(period.name);
    const uses = await listPeriodUses(db, tenantId, period.id);
    if (uses.length > 0) {
      throw conflict("PERIOD_IN_USE", "Other records still use this period, so it cannot be deleted.", {
        name: period.name,
        uses,
      });
    }
    if (!(await deletePlannedPeriod(db, tenantId, academicYearId, period.id))) {
      throw academicErrors.periodStarted(period.name);
    }
  }

  // The numbers are unique in a year, so they are moved out of the way before they are given again.
  await setAsidePeriodSequences(db, tenantId, academicYearId);
  const added: Parameters<typeof insertPeriods>[1] = [];
  for (const [index, { id, ...values }] of sent.entries()) {
    const sequence = index + 1;
    if (id) {
      await updatePeriod(db, tenantId, academicYearId, id, { ...values, sequence });
    }
    else {
      added.push({
        ...values,
        tenantId,
        academicYearId,
        sequence,
      });
    }
  }
  await insertPeriods(db, added);
}
