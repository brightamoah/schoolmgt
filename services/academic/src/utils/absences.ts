import type { AbsenceListQuery, AbsenceNotice, AbsenceRequest, RequestAbsenceInput } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { AbsenceRow } from "../queries/attendance/absences";
import type { Actor } from "./attendance";
import { ABSENCE_BACK_DAYS, addDays } from "@athena/contracts";
import {
  closeAbsence,
  findAbsence,
  findGuardianByUser,
  findOverlappingAbsence,
  insertAbsence,
  listLearnerAbsences,
  listPrimaryGuardians,
  pageAbsences,
} from "../queries/attendance/absences";
import { absenceErrors, studentErrors } from "./errors";
import { loadFamilyLearners } from "./family";

function toAbsence(row: AbsenceRow): AbsenceRequest {
  return {
    id: row.id,
    learner_id: row.learnerId,
    learner_name: `${row.learner.firstName} ${row.learner.lastName}`,
    admission_number: row.learner.admissionNumber,
    class_name: row.learner.enrolments[0]?.classGroup.name ?? null,
    starts_on: row.startsOn,
    ends_on: row.endsOn,
    reason: row.reason,
    note: row.note,
    status: row.status,
    decision_note: row.decisionNote,
    created_at: row.createdAt.toISOString(),
  };
}

type FamilyScope = { userId: string; learnerId: string };

/** Only a guardian speaks for a learner; the same answer for "does not exist" and "not yours". */
async function requireGuardianOf(db: DbClient, tenantId: string, { userId, learnerId }: FamilyScope) {
  const learner = (await loadFamilyLearners(db, tenantId, userId)).find(item => item.id === learnerId);
  if (!learner?.relationship) throw studentErrors.learnerNotFound();
  return learner;
}

export async function loadFamilyAbsences(db: DbClient, tenantId: string, scope: FamilyScope): Promise<AbsenceRequest[]> {
  await requireGuardianOf(db, tenantId, scope);
  return (await listLearnerAbsences(db, tenantId, scope.learnerId)).map(toAbsence);
}

export async function requestAbsence(
  db: DbClient,
  tenantId: string,
  scope: FamilyScope,
  input: RequestAbsenceInput,
  today: string,
): Promise<AbsenceRequest> {
  const learner = await requireGuardianOf(db, tenantId, scope);
  if (input.starts_on < addDays(today, -ABSENCE_BACK_DAYS)) throw absenceErrors.tooOld();
  const dates = { startsOn: input.starts_on, endsOn: input.ends_on };
  if (await findOverlappingAbsence(db, tenantId, learner.id, dates)) throw absenceErrors.overlaps();
  const id = await insertAbsence(db, {
    ...dates,
    tenantId,
    institutionId: learner.institution_id,
    learnerId: learner.id,
    reason: input.reason,
    note: input.note,
    requestedByUserId: scope.userId,
  });
  return toAbsence((await findAbsence(db, tenantId, id))!);
}

export async function withdrawAbsence(db: DbClient, tenantId: string, scope: FamilyScope, id: string) {
  await requireGuardianOf(db, tenantId, scope);
  const row = await findAbsence(db, tenantId, id);
  if (!row || row.learnerId !== scope.learnerId) throw absenceErrors.notFound();
  if (!await closeAbsence(db, tenantId, id, { status: "withdrawn" })) throw absenceErrors.decided();
}

export async function loadAbsences(db: DbClient, query: AbsenceListQuery, actor: Actor) {
  const { rows, total } = await pageAbsences(db, query.tenant_id, {
    institutionId: query.institution_id,
    status: query.status,
    teacherId: actor.scope === "all"
      ? null
      : actor.userId,
    limit: query.page_size,
    offset: (query.page - 1) * query.page_size,
  });
  return {
    data: rows.map(toAbsence),
    meta: { total, page: query.page, page_size: query.page_size },
  };
}

type Decision = { institutionId: string; status: "approved" | "declined"; note: string | null };

export async function decideAbsence(db: DbClient, tenantId: string, id: string, decision: Decision, actor: Actor) {
  const row = await findAbsence(db, tenantId, id);
  const teaches = row?.learner.enrolments[0]?.classGroup.teachers.some(teacher => teacher.userId === actor.userId);
  // A class teacher does not learn about requests of other classes.
  if (!row || row.institutionId !== decision.institutionId || (actor.scope === "assigned" && !teaches)) {
    throw absenceErrors.notFound();
  }
  const changed = await closeAbsence(db, tenantId, id, {
    status: decision.status,
    decisionNote: decision.note,
    decidedByUserId: actor.userId,
    decidedAt: new Date(),
  });
  if (!changed) throw absenceErrors.decided();
  const guardian = await findGuardianByUser(db, tenantId, row.requestedByUserId);
  return {
    data: toAbsence((await findAbsence(db, tenantId, id))!),
    notify: guardian?.email
      ? { email: guardian.email, name: `${guardian.firstName} ${guardian.lastName}` }
      : null,
  };
}

/** Primary contacts with an email address of learners who were just marked absent. */
export async function loadAbsenceNotices(db: DbClient, tenantId: string, learnerIds: string[]): Promise<AbsenceNotice[]> {
  const learners = await listPrimaryGuardians(db, tenantId, learnerIds);
  return learners.flatMap(learner => learner.guardianLinks.flatMap(({ guardian }) => (guardian.email
    ? [
        {
          learner_name: `${learner.firstName} ${learner.lastName}`,
          email: guardian.email,
          name: `${guardian.firstName} ${guardian.lastName}`,
        },
      ]
    : [])));
}
