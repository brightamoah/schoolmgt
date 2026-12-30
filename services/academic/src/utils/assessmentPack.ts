import type { AssessmentPack } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { AssessmentActorContext } from "./assessment";
import { currentTerm, OFFLINE_ASSESSMENTS } from "@athena/contracts";
import { listYears } from "../queries/academic/years";
import {
  findPeriodWithYear,
  listAssessments,
  listMarksOf,
  listTaughtClasses,
} from "../queries/assessment/assessments";
import { listPublishedClassIds } from "../queries/assessment/results";
import { listRosterBetween } from "../queries/attendance/registers";
import { lockReason, summarise, teachesSubject } from "./assessment";

/**
 * What a device keeps to enter marks without internet. Only subjects the person teaches, also for people
 * who may see every class: a lost device should not hold the whole school.
 */
export async function loadAssessmentPack(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  actor: AssessmentActorContext,
  today: string,
): Promise<AssessmentPack> {
  const years = await listYears(db, tenantId, institutionId);
  const year = years.find(item => item.status === "active") ?? years[0];
  const term = currentTerm(year?.periods ?? [], today, ({ startsOn, endsOn }) => ({ from: startsOn, to: endsOn }));
  const pack: AssessmentPack = {
    institution_id: institutionId,
    academic_period_id: term?.id ?? null,
    learners: [],
    classes: [],
    sheets: [],
  };
  const period = term && await findPeriodWithYear(db, tenantId, term.id);
  if (!period) return pack;

  const classes = new Map((await listTaughtClasses(db, tenantId, period.academicYearId, actor.userId))
    .map(item => [item.id, item]));
  if (classes.size === 0) return pack;
  const classIds = Array.from(classes.keys());
  const rows = (await listAssessments(db, tenantId, {
    institutionId,
    academicPeriodId: period.id,
    classGroupIds: classIds,
  }))
    .filter(row => teachesSubject(classes.get(row.classGroupId)!, actor, row.courseId))
    .slice(0, OFFLINE_ASSESSMENTS);

  const [summaries, marks, roster, published] = await Promise.all([
    summarise(db, tenantId, rows, period),
    listMarksOf(db, tenantId, rows.map(row => row.id)),
    listRosterBetween(db, tenantId, classIds, { from: period.startsOn, to: period.endsOn }),
    listPublishedClassIds(db, tenantId, classIds, period.id),
  ]);

  pack.learners = [
    ...new Map(roster.map(({ learner }) => [learner.id, learner])).values(),
  ].map(learner => ({
    learner_id: learner.id,
    admission_number: learner.admissionNumber,
    first_name: learner.firstName,
    middle_name: learner.middleName,
    last_name: learner.lastName,
    preferred_name: learner.preferredName,
    sex: learner.sex,
    learner_status: learner.status,
  }));

  const membersOf = Map.groupBy(roster, item => item.classGroupId);
  pack.classes = Array.from(classes.values(), classGroup => ({
    class_group_id: classGroup.id,
    locked_reason: lockReason(classGroup, period, published.includes(classGroup.id)),
    members: (membersOf.get(classGroup.id) ?? []).map(({ learner, enrolledOn, leftOn }) => ({
      learner_id: learner.id,
      enrolled_on: enrolledOn,
      left_on: leftOn,
    })),
  }));

  const marksOf = Map.groupBy(marks, mark => mark.assessmentId);
  pack.sheets = rows.map((row, index) => ({
    assessment: summaries[index]!,
    version: row.version,
    marks: (marksOf.get(row.id) ?? []).map(mark => ({
      learner_id: mark.learnerId,
      score: mark.score,
      flag: mark.flag,
      comment: mark.comment,
    })),
  }));
  return pack;
}
