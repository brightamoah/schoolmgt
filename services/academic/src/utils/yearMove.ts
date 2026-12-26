import type { YearMoveDecision, YearMoveOutcome, YearMoveOverview } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { listYearPeriods } from "../queries/academic/periods";
import { findYearHeader } from "../queries/academic/years";
import { closeClassEnrolments, countYearEnrolments, learnersEnrolledInYear, lockClass } from "../queries/student/enrolments";
import { graduateLearners } from "../queries/student/learners";
import { placeLearners } from "./enrolment";
import { academicErrors, studentErrors } from "./errors";

const closedAs = {
  promoted: "promoted",
  repeated: "repeated",
  graduated: "completed",
} as const satisfies Record<YearMoveOutcome, string>;

/** `2027-07-30` → `2027-07-31`. */
export function dayAfter(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/**
 * The last day of a year's last term, and whether learners may leave their classes. Moving them
 * earlier would take them off registers and mark sheets that are still in use.
 */
export function yearEnd(
  year: { status: string; endsOn: string },
  periods: { endsOn: string }[],
  today: string,
): { lastDay: string; ready: boolean } {
  const lastDay = periods.reduce<string | null>((latest, period) =>
    latest === null || period.endsOn > latest
      ? period.endsOn
      : latest, null) ?? year.endsOn;
  if (today > lastDay) return { lastDay, ready: true };
  return year.status === "closed"
    ? { lastDay: today, ready: true }
    : { lastDay, ready: false };
}

async function loadYears(db: DbClient, tenantId: string, institutionId: string, fromId: string, toId: string, today: string) {
  const from = await findYearHeader(db, tenantId, fromId);
  const to = await findYearHeader(db, tenantId, toId);
  if (from?.institutionId !== institutionId || to?.institutionId !== institutionId) throw academicErrors.yearNotFound();
  if (to.startsOn <= from.startsOn) throw studentErrors.yearOrder();
  return {
    from,
    to,
    end: yearEnd(from, await listYearPeriods(db, tenantId, from.id), today),
  };
}

export async function loadYearMove(
  db: DbClient,
  tenantId: string,
  query: { institution_id: string; from_year_id: string; to_year_id: string; today: string },
): Promise<YearMoveOverview> {
  const { from, to, end } = await loadYears(
    db,
    tenantId,
    query.institution_id,
    query.from_year_id,
    query.to_year_id,
    query.today,
  );
  const leaving = await countYearEnrolments(db, tenantId, query.institution_id, from.id);
  const joined = await countYearEnrolments(db, tenantId, query.institution_id, to.id);

  return {
    last_day: end.lastDay,
    ready: end.ready,
    classes: [
      ...Map.groupBy(leaving, row => row.classGroupId),
    ].map(([id, rows]) => {
      const total = (status: string) => rows.find(row => row.status === status)?.count ?? 0;
      return {
        class_group_id: id,
        remaining: total("active"),
        promoted: total("promoted"),
        repeated: total("repeated"),
        graduated: total("completed"),
      };
    }),
    targets: joined
      .filter(row => row.status === "active")
      .map(row => ({ class_group_id: row.classGroupId, enrolled: row.count })),
  };
}

/** Moves the learners of one class to the next year inside the caller's transaction. */
export async function moveClassToYear(
  db: DbClient,
  tenantId: string,
  input: {
    institution_id: string;
    class_group_id: string;
    to_year_id: string;
    decisions: YearMoveDecision[];
    override_capacity: boolean;
    today: string;
  },
) {
  const { institution_id: institutionId, decisions } = input;
  const source = await lockClass(db, tenantId, input.class_group_id);
  if (!source || source.institutionId !== institutionId) throw academicErrors.classNotFound();
  const { to, end } = await loadYears(
    db,
    tenantId,
    institutionId,
    source.academicYearId,
    input.to_year_id,
    input.today,
  );
  if (!end.ready) throw studentErrors.yearNotFinished(end.lastDay);

  const byOutcome = Map.groupBy(decisions, decision => decision.outcome);
  const idsOf = (outcome: YearMoveOutcome) => (byOutcome.get(outcome) ?? []).map(decision => decision.learner_id);

  // `left_on` is the first day someone is no longer in the class, so the last day still counts.
  const leftOn = dayAfter(end.lastDay);
  for (const outcome of byOutcome.keys()) {
    const ids = idsOf(outcome);
    const closed = await closeClassEnrolments(db, tenantId, source.id, ids, { status: closedAs[outcome], leftOn });
    if (closed.length !== ids.length) throw studentErrors.notInClass();
  }

  const graduates = idsOf("graduated");
  if ((await learnersEnrolledInYear(db, tenantId, to.id, graduates)).size > 0) throw studentErrors.alreadyEnrolled();
  if ((await graduateLearners(db, tenantId, graduates, end.lastDay)).length !== graduates.length) {
    throw studentErrors.learnerNotActive();
  }

  const byClass = Map.groupBy(
    decisions.filter(decision => decision.class_group_id !== null),
    decision => decision.class_group_id!,
  );
  // One fixed order, so two classes moved at the same time cannot block each other.
  for (const classGroupId of [
    ...byClass.keys(),
  ].sort()) {
    const target = await lockClass(db, tenantId, classGroupId);
    if (target?.academicYearId !== to.id) throw academicErrors.classNotFound();
    await placeLearners(db, tenantId, {
      institutionId,
      classGroupId,
      learnerIds: byClass.get(classGroupId)!.map(decision => decision.learner_id),
      enrolledOn: to.startsOn > leftOn
        ? to.startsOn
        : leftOn,
      overrideCapacity: input.override_capacity,
    });
  }

  return {
    class_name: source.name,
    promoted: idsOf("promoted").length,
    repeated: idsOf("repeated").length,
    graduated: graduates.length,
  };
}
