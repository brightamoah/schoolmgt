import type {
  AssessmentActor,
  AssessmentSummary,
  MarkFlag,
  MarkSheet,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { AssessmentClass, AssessmentWithNames, PeriodWithYear } from "../queries/assessment/assessments";
import type { StoredMark } from "./assessmentRules";
import { roundTo, teachesCourse } from "@athena/contracts";
import {
  advanceAssessment,
  countMarks,
  deleteAssessment,
  deleteAssessmentMarks,
  findAssessment,
  findAssessmentClass,
  findCourse,
  findPeriodWithYear,
  highestScore,
  insertAssessment,
  insertMarkCorrections,
  listAssessments,
  listSheetMarks,
  listTaughtSubjects,
  listTeacherClassIds,
  summariseAssessmentMarks,
  updateAssessment,
  upsertAssessmentMarks,
} from "../queries/assessment/assessments";
import { listComponentsFor } from "../queries/assessment/components";
import { listClassMembersInRange } from "../queries/assessment/reports";
import { findPublication } from "../queries/assessment/results";
import { listClassLearnersInRange, listRosterOn } from "../queries/attendance/registers";
import { lockClass } from "../queries/student/enrolments";
import { markChanges, marksValid, splitSheetEntries, unmarkedAfterSave } from "./assessmentRules";
import { academicErrors, assessmentErrors, changeErrors } from "./errors";
import { teachingModeOf } from "./mappers";

export type AssessmentActorContext = {
  userId: string;
  scope: AssessmentActor["actor_scope"];
  canManage: boolean;
};

export function assessmentActorFrom(input: AssessmentActor): AssessmentActorContext {
  return { userId: input.actor_user_id, scope: input.actor_scope, canManage: input.actor_can_manage };
}

export function teachesClass(classGroup: Pick<AssessmentClass, "teachers">, actor: AssessmentActorContext): boolean {
  return classGroup.teachers.some(teacher => teacher.userId === actor.userId);
}

/** Readers with `all` scope see every class; teachers only theirs. */
export function assertCanRead(classGroup: AssessmentClass, actor: AssessmentActorContext) {
  if (actor.scope === "assigned" && !teachesClass(classGroup, actor)) throw assessmentErrors.notClassTeacher();
}

/**
 * The subjects somebody may mark. A class teacher has every subject, or only those without a teacher of their own
 * where the level is taught by subject teachers (`teachesCourse`).
 */
export function teachesSubject(classGroup: AssessmentClass, actor: AssessmentActorContext, courseId: string): boolean {
  return teachesCourse(
    {
      teaching_mode: teachingModeOf(classGroup.level),
      teachers: classGroup.teachers.map(teacher => ({ user_id: teacher.userId })),
      subject_teachers: classGroup.subjectTeachers.map(teacher => ({ user_id: teacher.userId, course_id: teacher.courseId })),
    },
    actor.userId,
    courseId,
  );
}

/** Who may add and mark a subject's assessments: assessment managers, class and subject teachers. */
export function canWriteSubject(classGroup: AssessmentClass, actor: AssessmentActorContext, courseId: string): boolean {
  return actor.canManage || teachesSubject(classGroup, actor, courseId);
}

/** Writers for the whole class (remarks): people who manage assessment, or the class's own teachers. */
export function canWrite(classGroup: AssessmentClass, actor: AssessmentActorContext): boolean {
  return actor.canManage || teachesClass(classGroup, actor);
}

export async function loadClass(db: DbClient, tenantId: string, institutionId: string, classGroupId: string) {
  const classGroup = await findAssessmentClass(db, tenantId, classGroupId);
  if (!classGroup || classGroup.institutionId !== institutionId) throw academicErrors.classNotFound();
  return classGroup;
}

/** The term, checked to belong to the class's academic year. */
export async function loadClassPeriod(db: DbClient, tenantId: string, classGroup: AssessmentClass, periodId: string) {
  const period = await findPeriodWithYear(db, tenantId, periodId);
  if (!period) throw academicErrors.periodNotFound();
  if (period.academicYearId !== classGroup.academicYearId) throw assessmentErrors.periodNotInClassYear();
  return period;
}

function toSummary(
  row: AssessmentWithNames,
  counts: { marked: number; average: number | null },
  roster: number,
): AssessmentSummary {
  return {
    id: row.id,
    institution_id: row.institutionId,
    class_group_id: row.classGroupId,
    class_name: row.classGroup.name,
    course_id: row.courseId,
    course_name: row.course.name,
    course_code: row.course.code,
    academic_period_id: row.academicPeriodId,
    period_name: row.period.name,
    component_id: row.componentId,
    component_name: row.component.name,
    component_kind: row.component.kind,
    component_weight: row.component.weight,
    title: row.title,
    max_score: row.maxScore,
    held_on: row.heldOn,
    status: row.status,
    marked: counts.marked,
    roster,
    average_percent: counts.average,
    published_at: row.publishedAt?.toISOString() ?? null,
    updated_at: row.updatedAt.toISOString(),
  };
}

export async function summarise(db: DbClient, tenantId: string, rows: AssessmentWithNames[], period: { startsOn: string; endsOn: string }) {
  const classIds = [
    ...new Set(rows.map(row => row.classGroupId)),
  ];
  const [counts, members] = await Promise.all([
    summariseAssessmentMarks(db, tenantId, rows.map(row => row.id)),
    listClassMembersInRange(db, tenantId, classIds, period.startsOn, period.endsOn),
  ]);

  const rosterSize = new Map<string, Set<string>>();
  for (const member of members) {
    const set = rosterSize.get(member.classGroupId) ?? new Set<string>();
    set.add(member.learnerId);
    rosterSize.set(member.classGroupId, set);
  }
  const byAssessment = new Map(counts.map(count => [count.assessmentId, count]));

  return rows.map((row) => {
    const count = byAssessment.get(row.id);
    return toSummary(
      row,
      {
        marked: count?.marked ?? 0,
        average: count?.averagePercent === null || count?.averagePercent === undefined
          ? null
          : roundTo(Number(count.averagePercent), 1),
      },
      rosterSize.get(row.classGroupId)?.size ?? 0,
    );
  });
}

export async function listAssessmentSummaries(
  db: DbClient,
  tenantId: string,
  query: { institution_id: string; academic_period_id: string; class_group_id?: string | undefined; course_id?: string | undefined },
  actor: AssessmentActorContext,
): Promise<AssessmentSummary[]> {
  const period = await findPeriodWithYear(db, tenantId, query.academic_period_id);
  if (!period || period.academicYear.institutionId !== query.institution_id) throw academicErrors.periodNotFound();

  let classGroupIds = query.class_group_id
    ? [query.class_group_id]
    : undefined;
  let taught: { classIds: Set<string>; subjects: Set<string> } | null = null;
  if (actor.scope === "assigned") {
    const [classIds, subjects] = await Promise.all([
      listTeacherClassIds(db, tenantId, actor.userId),
      listTaughtSubjects(db, tenantId, actor.userId),
    ]);
    taught = {
      classIds: new Set(classIds),
      subjects: new Set(subjects.map(item => `${item.classGroupId}:${item.courseId}`)),
    };
    const own = [
      ...new Set([
        ...classIds,
        ...subjects.map(item => item.classGroupId),
      ]),
    ];
    classGroupIds = classGroupIds
      ? classGroupIds.filter(id => own.includes(id))
      : own;
  }

  const rows = await listAssessments(db, tenantId, {
    institutionId: query.institution_id,
    academicPeriodId: query.academic_period_id,
    ...(classGroupIds
      ? { classGroupIds }
      : {}),
    ...(query.course_id
      ? { courseId: query.course_id }
      : {}),
  });
  const visible = taught
    ? rows.filter(row => taught.classIds.has(row.classGroupId) || taught.subjects.has(`${row.classGroupId}:${row.courseId}`))
    : rows;
  return summarise(db, tenantId, visible, period);
}

/** One assessment as the list shows it, for somebody who may read its class. */
export async function loadAssessment(
  db: DbClient,
  tenantId: string,
  id: string,
  institutionId: string,
  actor: AssessmentActorContext,
): Promise<AssessmentSummary> {
  return (await loadMarkSheet(db, tenantId, id, institutionId, actor)).assessment;
}

async function loadSummary(db: DbClient, tenantId: string, id: string): Promise<AssessmentSummary> {
  const row = await findAssessment(db, tenantId, id);
  if (!row) throw assessmentErrors.assessmentNotFound();
  const period = await findPeriodWithYear(db, tenantId, row.academicPeriodId);
  const [summary] = await summarise(db, tenantId, [row], period ?? { startsOn: "0001-01-01", endsOn: "9999-12-31" });
  return summary!;
}

type AssessmentFields = { componentId: string; title: string; maxScore: number; heldOn: string | null };

async function checkFields(
  db: DbClient,
  tenantId: string,
  classGroup: AssessmentClass,
  period: PeriodWithYear,
  fields: AssessmentFields,
) {
  const components = await listComponentsFor(db, tenantId, classGroup.institutionId, classGroup.levelId);
  if (components.length === 0) throw assessmentErrors.noComponents();
  if (!components.some(component => component.id === fields.componentId)) throw assessmentErrors.componentNotForClass();
  if (fields.heldOn && (fields.heldOn < period.startsOn || fields.heldOn > period.endsOn)) {
    throw assessmentErrors.dateOutsidePeriod();
  }
}

/** Holds the class row so marks cannot change while its results are being published, and vice versa. */
async function assertResultsOpen(db: DbClient, tenantId: string, classGroupId: string, periodId: string) {
  await lockClass(db, tenantId, classGroupId);
  const publication = await findPublication(db, tenantId, classGroupId, periodId);
  if (publication?.status === "published") throw assessmentErrors.resultsPublished();
}

function assertWritable(
  classGroup: AssessmentClass,
  period: PeriodWithYear,
  actor: AssessmentActorContext,
  courseId: string,
) {
  if (!canWriteSubject(classGroup, actor, courseId)) throw assessmentErrors.notClassTeacher();
  if (period.academicYear.status === "closed") throw academicErrors.yearClosed();
}

export async function createAssessment(
  db: DbClient,
  tenantId: string,
  input: {
    institution_id: string;
    class_group_id: string;
    course_id: string;
    academic_period_id: string;
    component_id: string;
    title: string;
    max_score: number;
    held_on: string | null;
    /** Made on the device that sends it. */
    id?: string | undefined;
  },
  actor: AssessmentActorContext,
): Promise<AssessmentSummary> {
  const classGroup = await loadClass(db, tenantId, input.institution_id, input.class_group_id);
  const period = await loadClassPeriod(db, tenantId, classGroup, input.academic_period_id);
  assertWritable(classGroup, period, actor, input.course_id);
  if (classGroup.status === "archived") throw assessmentErrors.classArchived();

  const course = await findCourse(db, tenantId, input.course_id);
  if (!course || course.institutionId !== input.institution_id) throw assessmentErrors.courseNotFound();

  const fields = {
    componentId: input.component_id,
    title: input.title,
    maxScore: roundTo(input.max_score, 2),
    heldOn: input.held_on,
  };
  await checkFields(db, tenantId, classGroup, period, fields);
  await assertResultsOpen(db, tenantId, classGroup.id, period.id);

  const created = await insertAssessment(db, {
    tenantId,
    institutionId: input.institution_id,
    classGroupId: classGroup.id,
    courseId: course.id,
    academicPeriodId: period.id,
    createdBy: actor.userId,
    ...fields,
    ...(input.id
      ? { id: input.id }
      : {}),
  });
  if (!created) throw changeErrors.idUsed();
  return loadSummary(db, tenantId, created.id);
}

async function loadOwnedAssessment(db: DbClient, tenantId: string, institutionId: string, id: string) {
  const row = await findAssessment(db, tenantId, id);
  if (!row || row.institutionId !== institutionId) throw assessmentErrors.assessmentNotFound();
  const classGroup = await loadClass(db, tenantId, institutionId, row.classGroupId);
  const period = await loadClassPeriod(db, tenantId, classGroup, row.academicPeriodId);
  return { row, classGroup, period };
}

export async function editAssessment(
  db: DbClient,
  tenantId: string,
  id: string,
  input: { institution_id: string; component_id: string; title: string; max_score: number; held_on: string | null },
  actor: AssessmentActorContext,
): Promise<AssessmentSummary> {
  const { row, classGroup, period } = await loadOwnedAssessment(db, tenantId, input.institution_id, id);
  assertWritable(classGroup, period, actor, row.courseId);
  await assertResultsOpen(db, tenantId, classGroup.id, period.id);

  const fields = {
    componentId: input.component_id,
    title: input.title,
    maxScore: roundTo(input.max_score, 2),
    heldOn: input.held_on,
  };
  await checkFields(db, tenantId, classGroup, period, fields);
  const highest = await highestScore(db, tenantId, id);
  if (highest !== null && highest > fields.maxScore) throw assessmentErrors.maxBelowScores();

  await updateAssessment(db, tenantId, id, fields);
  return loadSummary(db, tenantId, id);
}

export async function removeAssessment(
  db: DbClient,
  tenantId: string,
  id: string,
  institutionId: string,
  actor: AssessmentActorContext,
) {
  const { row, classGroup, period } = await loadOwnedAssessment(db, tenantId, institutionId, id);
  assertWritable(classGroup, period, actor, row.courseId);
  await assertResultsOpen(db, tenantId, classGroup.id, period.id);
  if (await countMarks(db, tenantId, id) > 0) throw assessmentErrors.assessmentHasMarks();
  await deleteAssessment(db, tenantId, id);
}

/** The learners an assessment is marked for: the class on its date, or during the term without one. */
async function sheetRoster(
  db: DbClient,
  tenantId: string,
  row: AssessmentWithNames,
  period: PeriodWithYear,
) {
  if (row.heldOn) {
    const roster = await listRosterOn(db, tenantId, [row.classGroupId], row.heldOn);
    return roster.map(item => item.learner);
  }
  return listClassLearnersInRange(db, tenantId, row.classGroupId, period.startsOn, period.endsOn);
}

type LockedReason = NonNullable<MarkSheet["locked_reason"]>;

async function sheetLock(
  db: DbClient,
  tenantId: string,
  classGroup: AssessmentClass,
  period: PeriodWithYear,
  actor: AssessmentActorContext,
  courseId: string,
): Promise<LockedReason | null> {
  if (!canWriteSubject(classGroup, actor, courseId)) return "not_your_class";
  const publication = await findPublication(db, tenantId, classGroup.id, period.id);
  return lockReason(classGroup, period, publication?.status === "published");
}

/** Why somebody who teaches a class cannot change its marks now. */
export function lockReason(
  classGroup: AssessmentClass,
  period: PeriodWithYear,
  resultsPublished: boolean,
): LockedReason | null {
  if (period.academicYear.status === "closed") return "year_closed";
  if (classGroup.status === "archived") return "class_archived";
  return resultsPublished
    ? "results_published"
    : null;
}

export async function loadMarkSheet(
  db: DbClient,
  tenantId: string,
  id: string,
  institutionId: string,
  actor: AssessmentActorContext,
): Promise<MarkSheet> {
  const { row, classGroup, period } = await loadOwnedAssessment(db, tenantId, institutionId, id);
  // A class teacher may read every subject of their class, also those they do not mark.
  if (actor.scope === "assigned" && !teachesClass(classGroup, actor) && !teachesSubject(classGroup, actor, row.courseId)) {
    throw assessmentErrors.notClassTeacher();
  }

  const [roster, marks, locked, summary] = await Promise.all([
    sheetRoster(db, tenantId, row, period),
    listSheetMarks(db, tenantId, id),
    sheetLock(db, tenantId, classGroup, period, actor, row.courseId),
    loadSummary(db, tenantId, id),
  ]);
  const byLearner = new Map(marks.map(mark => [mark.learnerId, mark]));

  return {
    assessment: summary,
    version: row.version,
    editable: locked === null,
    locked_reason: locked,
    requires_reason: row.status === "published",
    learners: roster.map((learner) => {
      const mark = byLearner.get(learner.id);
      return {
        learner_id: learner.id,
        admission_number: learner.admissionNumber,
        first_name: learner.firstName,
        middle_name: learner.middleName,
        last_name: learner.lastName,
        preferred_name: learner.preferredName,
        sex: learner.sex,
        learner_status: learner.status,
        score: mark?.score ?? null,
        flag: mark?.flag ?? null,
        comment: mark?.comment ?? null,
      };
    }),
    corrections: marks
      .flatMap(mark => mark.corrections.map(correction => ({
        learner_id: mark.learnerId,
        from_score: correction.fromScore,
        from_flag: correction.fromFlag,
        to_score: correction.toScore,
        to_flag: correction.toFlag,
        reason: correction.reason,
        corrected_by: correction.correctedBy,
        corrected_at: correction.correctedAt.toISOString(),
      })))
      .sort((a, b) => b.corrected_at.localeCompare(a.corrected_at)),
  };
}

export type SaveSheetCommand = {
  institutionId: string;
  version: number;
  publish: boolean;
  correctionReason: string | null;
  marks: { learner_id: string; score: number | null; flag: MarkFlag | null; comment: string | null }[];
};

/**
 * Saves the marks of one assessment in the caller's transaction. Refuses stale versions, learners
 * not on the roster, invalid scores, incomplete publication and unexplained changes to published
 * marks; every change to a published mark is kept as a correction.
 */
export async function saveMarkSheet(
  db: DbClient,
  tenantId: string,
  id: string,
  command: SaveSheetCommand,
  actor: AssessmentActorContext,
): Promise<MarkSheet> {
  const found = await loadOwnedAssessment(db, tenantId, command.institutionId, id);
  await lockClass(db, tenantId, found.classGroup.id);
  // Read again under the lock: the maximum score or status may have changed while waiting.
  const { row, classGroup, period } = await loadOwnedAssessment(db, tenantId, command.institutionId, id);
  const locked = await sheetLock(db, tenantId, classGroup, period, actor, row.courseId);
  if (locked === "not_your_class") throw assessmentErrors.notClassTeacher();
  if (locked === "results_published") throw assessmentErrors.resultsPublished();
  if (locked === "class_archived") throw assessmentErrors.classArchived();
  if (locked) throw academicErrors.yearClosed();

  const roster = await sheetRoster(db, tenantId, row, period);
  const rosterIds = roster.map(learner => learner.id);
  const onRoster = new Set(rosterIds);
  const existing = await listSheetMarks(db, tenantId, id);
  const stored = new Map<string, StoredMark>(existing.map(mark => [
    mark.learnerId,
    { score: mark.score, flag: mark.flag },
  ]));
  // Learners who left after being marked keep their marks and may still be corrected.
  if (command.marks.some(mark => !onRoster.has(mark.learner_id) && !stored.has(mark.learner_id))) {
    throw assessmentErrors.learnerNotInClass();
  }

  const { upserts, removals } = splitSheetEntries(command.marks.map(mark => ({
    ...mark,
    score: mark.score === null
      ? null
      : roundTo(mark.score, 2),
  })));
  if (!marksValid(upserts, row.maxScore)) throw assessmentErrors.invalidMark();

  const published = row.status === "published";
  const realRemovals = removals.filter(learnerId => stored.has(learnerId));
  if (published && realRemovals.length > 0) throw assessmentErrors.markRemovalNotAllowed();

  const changes = published
    ? markChanges(stored, upserts)
    : [];
  if (changes.length > 0 && !command.correctionReason) throw assessmentErrors.correctionReasonRequired();

  if (published || command.publish) {
    const missing = unmarkedAfterSave(rosterIds, stored, upserts, realRemovals);
    if (missing.length > 0) throw assessmentErrors.sheetIncomplete(missing.length);
  }

  const publishing = command.publish && !published;
  const advanced = await advanceAssessment(
    db,
    tenantId,
    id,
    command.version,
    publishing
      ? {
          status: "published",
          publishedBy: actor.userId,
          publishedAt: new Date(),
        }
      : {},
  );
  if (!advanced) throw assessmentErrors.sheetChanged();

  await deleteAssessmentMarks(db, tenantId, id, realRemovals);
  const saved = await upsertAssessmentMarks(db, tenantId, id, actor.userId, upserts);
  const markIds = new Map(saved.map(mark => [mark.learnerId, mark.id]));
  await insertMarkCorrections(db, changes.map(change => ({
    tenantId,
    markId: markIds.get(change.learnerId)!,
    fromScore: change.from.score,
    fromFlag: change.from.flag,
    toScore: change.to.score,
    toFlag: change.to.flag,
    reason: command.correctionReason!,
    correctedBy: actor.userId,
  })));

  return loadMarkSheet(db, tenantId, id, command.institutionId, actor);
}
