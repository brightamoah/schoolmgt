import type { DbClient } from "@athena/database";
import { listYearPeriods } from "../queries/academic/periods";
import { periodPlacementProblem } from "./calendarRules";
import { conflict } from "./errors";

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
