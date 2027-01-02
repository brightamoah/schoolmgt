import type {
  ClassOutcome,
  ClassReportCards,
  ClassResults,
  ComponentScore,
  ReportCard,
  ReportCardDesign,
  RuleBand,
  SubjectOutcome,
} from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { AssessmentClass, PeriodWithYear } from "../queries/assessment/assessments";
import type { AssessmentActorContext } from "./assessment";
import {
  assembleReportCard,
  buildClassResults,
  DEFAULT_ASSESSMENT_SETTINGS,
  finaliseClassResults,
  normalizeReportCardDesign,
  summariseMarks,
} from "@athena/contracts";
import { findPeriodWithYear, listClassTermAssessments, listMarksOf } from "../queries/assessment/assessments";
import { listComponentsFor } from "../queries/assessment/components";
import { findAssessmentSettings, findGradingScheme, findLevelScheme } from "../queries/assessment/grading";
import {
  findLatestLearnerEnrolment,
  findNextPeriod,
  findReportLearner,
  findTermClasses,
  findTermEnrolment,
  listReportLearners,
  listYearPeriods,
} from "../queries/assessment/reports";
import {
  findLatestPublishedForLearner,
  findPublication,
  findReportRemarks,
  listPublishedPeriods,
  listReportRemarks,
  listSubjectResults,
  reopenPublication,
  savePublication,
  upsertReportRemarks,
} from "../queries/assessment/results";
import { listClassLearnersInRange, listLearnerMarks, listMarkStatuses } from "../queries/attendance/registers";

import { lockClass } from "../queries/student/enrolments";
import { assertCanRead, canWrite, loadClass, loadClassPeriod, teachesClass } from "./assessment";
import { bandsFromRows } from "./assessmentSetup";
import { academicErrors, assessmentErrors, studentErrors } from "./errors";
import { photoVersion } from "./photos";

type Scheme = { id: string; name: string; version: number; bands: ReturnType<typeof bandsFromRows> };

/** The scheme a class grades with: its level's own, else the school default, else none. */
async function resolveScheme(db: DbClient, tenantId: string, classGroup: AssessmentClass): Promise<Scheme | null> {
  const link = classGroup.levelId
    ? await findLevelScheme(db, tenantId, classGroup.levelId)
    : null;
  const schemeId = link?.schemeId
    ?? (await findAssessmentSettings(db, tenantId, classGroup.institutionId))?.defaultSchemeId
    ?? null;
  return loadScheme(db, tenantId, schemeId);
}

async function loadScheme(db: DbClient, tenantId: string, schemeId: string | null): Promise<Scheme | null> {
  if (!schemeId) return null;
  const scheme = await findGradingScheme(db, tenantId, schemeId);
  return scheme
    ? {
        id: scheme.id,
        name: scheme.name,
        version: scheme.version,
        bands: bandsFromRows(scheme.bands),
      }
    : null;
}

type Course = { id: string; name: string; code: string };
type Component = { id: string; name: string; kind: ComponentScore["kind"]; weight: number };
type Learner = { id: string; admissionNumber: string; firstName: string; lastName: string; preferredName: string | null };

/** Class results either live from marks (draft) or from the published snapshot. */
type ClassComputation = {
  status: "draft" | "published";
  publishedAt: Date | null;
  showPositions: boolean;
  scheme: Scheme | null;
  components: Component[];
  courses: Course[];
  assessmentsPerCourse: Map<string, number>;
  draftAssessments: number;
  learners: Learner[];
  outcome: ClassOutcome;
};

function byName(a: Course, b: Course) {
  return a.name.localeCompare(b.name, undefined, { numeric: true });
}

async function computeLive(
  db: DbClient,
  tenantId: string,
  classGroup: AssessmentClass,
  period: PeriodWithYear,
  learners: Learner[],
): Promise<Omit<ClassComputation, "status" | "publishedAt">> {
  const [components, assessments, scheme, settings] = await Promise.all([
    listComponentsFor(db, tenantId, classGroup.institutionId, classGroup.levelId),
    listClassTermAssessments(db, tenantId, classGroup.id, period.id),
    resolveScheme(db, tenantId, classGroup),
    findAssessmentSettings(db, tenantId, classGroup.institutionId),
  ]);
  const marks = await listMarksOf(db, tenantId, assessments.map(item => item.id));
  const courses = [
    ...new Map(assessments.map(item => [item.course.id, item.course])).values(),
  ].sort(byName);
  const showPositions = settings?.showPositions ?? DEFAULT_ASSESSMENT_SETTINGS.show_positions;

  const assessmentsPerCourse = new Map<string, number>();
  for (const item of assessments) assessmentsPerCourse.set(item.courseId, (assessmentsPerCourse.get(item.courseId) ?? 0) + 1);

  const outcome = buildClassResults({
    components: components.map(component => ({
      id: component.id,
      name: component.name,
      kind: component.kind,
      weight: component.weight,
    })),
    courseIds: courses.map(course => course.id),
    assessments: assessments.map(item => ({
      id: item.id,
      course_id: item.courseId,
      component_id: item.componentId,
      max_score: item.maxScore,
    })),
    marks: marks.map(mark => ({
      assessment_id: mark.assessmentId,
      learner_id: mark.learnerId,
      score: mark.score,
      flag: mark.flag,
    })),
    learnerIds: learners.map(learner => learner.id),
    bands: (scheme?.bands ?? null) as RuleBand[] | null,
    showPositions,
  });

  return {
    showPositions,
    scheme,
    components: components.map(component => ({
      id: component.id,
      name: component.name,
      kind: component.kind,
      weight: component.weight,
    })),
    courses,
    assessmentsPerCourse,
    draftAssessments: assessments.filter(item => item.status === "draft").length,
    learners,
    outcome,
  };
}

async function computeClass(
  db: DbClient,
  tenantId: string,
  classGroup: AssessmentClass,
  period: PeriodWithYear,
): Promise<ClassComputation> {
  const [publication, learners] = await Promise.all([
    findPublication(db, tenantId, classGroup.id, period.id),
    listClassLearnersInRange(db, tenantId, classGroup.id, period.startsOn, period.endsOn),
  ]);

  if (publication?.status !== "published") {
    return {
      status: "draft",
      publishedAt: null,
      ...await computeLive(db, tenantId, classGroup, period, learners),
    };
  }

  const [rows, scheme, assessments] = await Promise.all([
    listSubjectResults(db, tenantId, publication.id),
    loadScheme(db, tenantId, publication.schemeId),
    listClassTermAssessments(db, tenantId, classGroup.id, period.id),
  ]);
  const courses = [
    ...new Map(rows.map(row => [row.course.id, row.course])).values(),
  ].sort(byName);
  const components = new Map<string, Component>();
  const subjectsByLearner = new Map<string, (SubjectOutcome & { course_id: string })[]>();
  for (const row of rows) {
    const scores = row.components as ComponentScore[];
    for (const score of scores) {
      if (!components.has(score.component_id)) {
        components.set(score.component_id, {
          id: score.component_id,
          name: score.name,
          kind: score.kind,
          weight: score.weight,
        });
      }
    }
    const list = subjectsByLearner.get(row.learnerId) ?? [];
    list.push({
      course_id: row.courseId,
      components: scores,
      total: row.total,
      complete: row.complete,
      grade: row.grade,
      grade_point: row.gradePoint,
      remark: row.remark,
      is_pass: row.isPass,
    });
    subjectsByLearner.set(row.learnerId, list);
  }
  const order = new Map(courses.map((course, index) => [course.id, index]));
  // Learners who left after publication still have their published results.
  const known = new Set(learners.map(learner => learner.id));
  const missing = [
    ...subjectsByLearner.keys(),
  ].filter(id => !known.has(id));
  const extra: Learner[] = [];
  for (const learnerId of missing) {
    const learner = await findReportLearner(db, tenantId, learnerId);
    if (learner) extra.push(learner);
  }
  const allLearners = [
    ...learners,
    ...extra,
  ];

  const assessmentsPerCourse = new Map<string, number>();
  for (const item of assessments) assessmentsPerCourse.set(item.courseId, (assessmentsPerCourse.get(item.courseId) ?? 0) + 1);

  return {
    status: "published",
    publishedAt: publication.publishedAt,
    showPositions: publication.showPositions,
    scheme,
    components: [
      ...components.values(),
    ],
    courses,
    assessmentsPerCourse,
    draftAssessments: 0,
    learners: allLearners,
    outcome: finaliseClassResults(
      allLearners.map(learner => ({
        learner_id: learner.id,
        subjects: (subjectsByLearner.get(learner.id) ?? [])
          .sort((a, b) => (order.get(a.course_id) ?? 0) - (order.get(b.course_id) ?? 0)),
      })),
      courses.map(course => course.id),
      publication.showPositions,
    ),
  };
}

function toClassResults(
  classGroup: AssessmentClass,
  period: PeriodWithYear,
  computed: ClassComputation,
  actor: AssessmentActorContext,
): ClassResults {
  const stats = new Map(computed.outcome.subjects.map(subject => [subject.course_id, subject]));
  const outcomes = new Map(computed.outcome.learners.map(learner => [learner.learner_id, learner]));
  return {
    class_group_id: classGroup.id,
    class_name: classGroup.name,
    level_name: classGroup.level?.name ?? null,
    year: { id: period.academicYear.id, name: period.academicYear.name },
    period: { id: period.id, name: period.name },
    status: computed.status,
    published_at: computed.publishedAt?.toISOString() ?? null,
    show_positions: computed.showPositions,
    scheme: computed.scheme,
    components: computed.components,
    subjects: computed.courses.map((course) => {
      const stat = stats.get(course.id);
      return {
        course_id: course.id,
        name: course.name,
        code: course.code,
        assessments: computed.assessmentsPerCourse.get(course.id) ?? 0,
        average: stat?.average ?? null,
        highest: stat?.highest ?? null,
        lowest: stat?.lowest ?? null,
        graded: stat?.graded ?? 0,
      };
    }),
    learners: computed.learners.map((learner) => {
      const outcome = outcomes.get(learner.id);
      return {
        learner_id: learner.id,
        admission_number: learner.admissionNumber,
        first_name: learner.firstName,
        last_name: learner.lastName,
        preferred_name: learner.preferredName,
        subjects: outcome?.subjects ?? [],
        total: outcome?.total ?? null,
        average: outcome?.average ?? null,
        position: outcome?.position ?? null,
      };
    }),
    draft_assessments: computed.draftAssessments,
    can_publish: actor.canManage && period.academicYear.status !== "closed",
  };
}

type ClassKey = { institutionId: string; classGroupId: string; academicPeriodId: string };

export async function loadClassResults(
  db: DbClient,
  tenantId: string,
  key: ClassKey,
  actor: AssessmentActorContext,
): Promise<ClassResults> {
  const classGroup = await loadClass(db, tenantId, key.institutionId, key.classGroupId);
  assertCanRead(classGroup, actor);
  const period = await loadClassPeriod(db, tenantId, classGroup, key.academicPeriodId);
  return toClassResults(classGroup, period, await computeClass(db, tenantId, classGroup, period), actor);
}

/** Freezes the class's current results (graded with the scheme in force) and publishes them. */
export async function publishClassResults(
  db: DbClient,
  tenantId: string,
  key: ClassKey,
  actor: AssessmentActorContext,
): Promise<ClassResults> {
  if (!actor.canManage) throw assessmentErrors.publishForbidden();
  const classGroup = await loadClass(db, tenantId, key.institutionId, key.classGroupId);
  const period = await loadClassPeriod(db, tenantId, classGroup, key.academicPeriodId);
  if (period.academicYear.status === "closed") throw academicErrors.yearClosed();
  // Mark saves take the same lock, so the frozen results always match the marks.
  await lockClass(db, tenantId, classGroup.id);

  const learners = await listClassLearnersInRange(db, tenantId, classGroup.id, period.startsOn, period.endsOn);
  const live = await computeLive(db, tenantId, classGroup, period, learners);
  // Families would get empty report cards.
  if (live.outcome.learners.every(learner => learner.average === null)) throw assessmentErrors.noMarks(classGroup.name);
  await savePublication(
    db,
    {
      tenantId,
      institutionId: classGroup.institutionId,
      classGroupId: classGroup.id,
      academicPeriodId: period.id,
      schemeId: live.scheme?.id ?? null,
      showPositions: live.showPositions,
      publishedBy: actor.userId,
    },
    live.outcome.learners.flatMap(learner => learner.subjects.map(subject => ({
      learnerId: learner.learner_id,
      courseId: subject.course_id,
      components: subject.components,
      total: subject.total,
      complete: subject.complete,
      grade: subject.grade,
      gradePoint: subject.grade_point,
      remark: subject.remark,
      isPass: subject.is_pass,
      position: subject.position,
    }))),
  );
  return loadClassResults(db, tenantId, key, actor);
}

/** Back to draft so marks can be corrected; report cards stop showing the term until republished. */
export async function reopenClassResults(
  db: DbClient,
  tenantId: string,
  key: ClassKey,
  actor: AssessmentActorContext,
): Promise<ClassResults> {
  if (!actor.canManage) throw assessmentErrors.publishForbidden();
  const classGroup = await loadClass(db, tenantId, key.institutionId, key.classGroupId);
  const period = await loadClassPeriod(db, tenantId, classGroup, key.academicPeriodId);
  if (period.academicYear.status === "closed") throw academicErrors.yearClosed();
  // Mark saves take the same lock, so the frozen results always match the marks.
  await lockClass(db, tenantId, classGroup.id);
  const publication = await findPublication(db, tenantId, classGroup.id, period.id);
  if (publication?.status === "published") await reopenPublication(db, tenantId, publication.id);
  return loadClassResults(db, tenantId, key, actor);
}

// ---------------------------------------------------------------------------------------------
// Report cards
// ---------------------------------------------------------------------------------------------

/** The term a report card opens on when none is asked for. */
async function defaultPeriodId(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  today: string,
  publishedOnly: boolean,
): Promise<string | null> {
  const latestPublished = await findLatestPublishedForLearner(db, tenantId, learnerId);
  if (publishedOnly) return latestPublished?.academicPeriodId ?? null;

  const enrolment = await findLatestLearnerEnrolment(db, tenantId, learnerId);
  if (!enrolment) return latestPublished?.academicPeriodId ?? null;
  const periods = await listYearPeriods(db, tenantId, enrolment.academicYearId);
  const current = periods.find(period => period.startsOn <= today && period.endsOn >= today)
    ?? periods.filter(period => period.startsOn <= today).at(-1)
    ?? periods[0];
  return current?.id ?? latestPublished?.academicPeriodId ?? null;
}

function emptyRemarks(): ReportCard["remarks"] {
  return {
    conduct: null,
    interest: null,
    class_teacher_remark: null,
    head_teacher_remark: null,
    updated_at: null,
  };
}

function toReportLearner(learner: NonNullable<Awaited<ReturnType<typeof findReportLearner>>>): ReportCard["learner"] {
  return {
    id: learner.id,
    admission_number: learner.admissionNumber,
    first_name: learner.firstName,
    middle_name: learner.middleName,
    last_name: learner.lastName,
    preferred_name: learner.preferredName,
    sex: learner.sex,
    photo_version: photoVersion(learner.photoRef),
  };
}

function toReportRemarks(row: Awaited<ReturnType<typeof findReportRemarks>>): ReportCard["remarks"] {
  return row
    ? {
        conduct: row.conduct,
        interest: row.interest,
        class_teacher_remark: row.classTeacherRemark,
        head_teacher_remark: row.headTeacherRemark,
        updated_at: row.updatedAt.toISOString(),
      }
    : emptyRemarks();
}

function toReportAttendance(statuses: Parameters<typeof summariseMarks>[0]): ReportCard["attendance"] {
  const { attended, counted, rate } = summariseMarks(statuses);
  return counted === 0
    ? null
    : { attended, counted, rate };
}

/** The part of a report card that comes from the class's results; blank when they may not be seen. */
function resultsPart(computed: ClassComputation, learnerId: string, visible: boolean) {
  const card = visible
    ? assembleReportCard(computed.outcome, learnerId)
    : null;
  const courses = new Map(computed.courses.map(course => [course.id, course]));
  return {
    status: visible
      ? computed.status
      : "not_published" as const,
    published_at: computed.publishedAt?.toISOString() ?? null,
    show_positions: visible && computed.showPositions,
    scheme: visible
      ? computed.scheme
      : null,
    components: visible
      ? computed.components
      : [],
    subjects: (card?.subjects ?? []).map(subject => ({
      ...subject,
      name: courses.get(subject.course_id)?.name ?? "",
      code: courses.get(subject.course_id)?.code ?? "",
    })),
    total: card?.total ?? null,
    average: card?.average ?? null,
    position: card?.position ?? null,
    class_size: card?.class_size ?? 0,
    passed: card?.passed ?? 0,
  };
}

export async function loadReportCard(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  query: { institution_id: string; academic_period_id?: string | undefined; today: string; published_only: boolean },
  actor: AssessmentActorContext,
): Promise<ReportCard> {
  const [learner, settings] = await Promise.all([
    findReportLearner(db, tenantId, learnerId),
    findAssessmentSettings(db, tenantId, query.institution_id),
  ]);
  if (!learner || learner.institutionId !== query.institution_id) throw studentErrors.learnerNotFound();

  const design = normalizeReportCardDesign(settings?.reportDesign as Partial<ReportCardDesign> | null | undefined);

  const empty: ReportCard = {
    learner: toReportLearner(learner),
    class: null,
    year: null,
    period: null,
    period_ends_on: null,
    periods: [],
    status: "no_class",
    published_at: null,
    show_positions: false,
    design,
    scheme: null,
    components: [],
    subjects: [],
    total: null,
    average: null,
    position: null,
    class_size: 0,
    passed: 0,
    attendance: null,
    remarks: emptyRemarks(),
    next_term_begins: null,
    can_edit_remarks: false,
    can_edit_head_remark: false,
  };

  const periodId = query.academic_period_id
    ?? await defaultPeriodId(db, tenantId, learnerId, query.today, query.published_only || !actor.canManage);
  if (!periodId) return empty;
  const period = await findPeriodWithYear(db, tenantId, periodId);
  if (!period || period.academicYear.institutionId !== query.institution_id) throw academicErrors.periodNotFound();

  const [enrolment, periods, nextPeriod] = await Promise.all([
    findTermEnrolment(db, tenantId, learnerId, period),
    listYearPeriods(db, tenantId, period.academicYearId),
    findNextPeriod(db, tenantId, query.institution_id, period.endsOn),
  ]);
  const base = {
    ...empty,
    year: { id: period.academicYear.id, name: period.academicYear.name },
    period: { id: period.id, name: period.name },
    period_ends_on: period.endsOn,
    next_term_begins: nextPeriod?.startsOn ?? null,
  };
  if (!enrolment) {
    return {
      ...base,
      periods: periods.map(item => ({ id: item.id, name: item.name, published: false })),
    };
  }

  const classGroup = await loadClass(db, tenantId, query.institution_id, enrolment.classGroupId);
  // Published results on the learner profile are open to staff who can see the learner.
  if (!query.published_only) assertCanRead(classGroup, actor);

  const attendanceTo = query.today < period.endsOn
    ? query.today
    : period.endsOn;
  const [computed, published, remarks, attendanceMarks] = await Promise.all([
    computeClass(db, tenantId, classGroup, period),
    listPublishedPeriods(db, tenantId, [classGroup.id]),
    findReportRemarks(db, tenantId, learnerId, period.id),
    attendanceTo < period.startsOn
      ? Promise.resolve([])
      : listLearnerMarks(db, tenantId, learnerId, period.startsOn, attendanceTo),
  ]);
  const publishedIds = new Set(published.map(item => item.academicPeriodId));
  const visible = computed.status === "published" || (actor.canManage && !query.published_only);

  return {
    ...base,
    class: { id: classGroup.id, name: classGroup.name, level_name: classGroup.level?.name ?? null },
    periods: periods.map(item => ({
      id: item.id,
      name: item.name,
      published: publishedIds.has(item.id),
    })),
    ...resultsPart(computed, learnerId, visible),
    attendance: toReportAttendance(attendanceMarks.map(mark => mark.status)),
    remarks: toReportRemarks(remarks),
    can_edit_remarks: canWrite(classGroup, actor) && !query.published_only,
    can_edit_head_remark: actor.canManage && !query.published_only,
  };
}

/** Every report card of a class for one term, by surname, with the work shared between them. */
export async function loadClassReportCards(
  db: DbClient,
  tenantId: string,
  key: ClassKey & { today: string },
  actor: AssessmentActorContext,
): Promise<ClassReportCards> {
  const classGroup = await loadClass(db, tenantId, key.institutionId, key.classGroupId);
  assertCanRead(classGroup, actor);
  const period = await loadClassPeriod(db, tenantId, classGroup, key.academicPeriodId);
  const computed = await computeClass(db, tenantId, classGroup, period);
  const visible = computed.status === "published" || actor.canManage;
  const summary = {
    class_name: classGroup.name,
    period_name: period.name,
    year_name: period.academicYear.name,
    status: computed.status,
    visible,
  };
  if (!visible) return { ...summary, cards: [] };

  const graded = computed.outcome.learners
    .filter(learner => learner.subjects.length > 0)
    .map(learner => learner.learner_id);
  // Someone who changed class during the term gets one report card, from the class they ended in.
  const termClasses = await findTermClasses(db, tenantId, graded, period);
  const ids = graded.filter(id => (termClasses.get(id) ?? classGroup.id) === classGroup.id);

  const attendanceTo = key.today < period.endsOn
    ? key.today
    : period.endsOn;
  const [learners, remarks, marks, nextPeriod, settings] = await Promise.all([
    listReportLearners(db, tenantId, ids),
    listReportRemarks(db, tenantId, ids, period.id),
    attendanceTo < period.startsOn
      ? Promise.resolve([])
      : listMarkStatuses(db, tenantId, ids, period.startsOn, attendanceTo),
    findNextPeriod(db, tenantId, key.institutionId, period.endsOn),
    findAssessmentSettings(db, tenantId, key.institutionId),
  ]);
  const remarksByLearner = new Map(remarks.map(row => [row.learnerId, row]));
  const marksByLearner = Map.groupBy(marks, mark => mark.learnerId);
  const design = normalizeReportCardDesign(settings?.reportDesign as Partial<ReportCardDesign> | null | undefined);

  return {
    ...summary,
    cards: learners.map(learner => ({
      learner: toReportLearner(learner),
      class: { id: classGroup.id, name: classGroup.name, level_name: classGroup.level?.name ?? null },
      year: { id: period.academicYear.id, name: period.academicYear.name },
      period: { id: period.id, name: period.name },
      period_ends_on: period.endsOn,
      periods: [],
      design,
      ...resultsPart(computed, learner.id, true),
      attendance: toReportAttendance((marksByLearner.get(learner.id) ?? []).map(mark => mark.status)),
      remarks: toReportRemarks(remarksByLearner.get(learner.id) ?? null),
      next_term_begins: nextPeriod?.startsOn ?? null,
      can_edit_remarks: false,
      can_edit_head_remark: false,
    })),
  };
}

/**
 * Saves report-card remarks. Class teachers and people who manage assessment write conduct,
 * interest and the class teacher's remark; only the latter write the head teacher's remark (it is
 * left as it is for everyone else).
 */
export async function saveReportRemarks(
  db: DbClient,
  tenantId: string,
  input: {
    institution_id: string;
    learner_id: string;
    academic_period_id: string;
    conduct: string | null;
    interest: string | null;
    class_teacher_remark: string | null;
    head_teacher_remark: string | null;
  },
  actor: AssessmentActorContext,
): Promise<ReportCard["remarks"]> {
  const learner = await findReportLearner(db, tenantId, input.learner_id);
  if (!learner || learner.institutionId !== input.institution_id) throw studentErrors.learnerNotFound();
  const period = await findPeriodWithYear(db, tenantId, input.academic_period_id);
  if (!period || period.academicYear.institutionId !== input.institution_id) throw academicErrors.periodNotFound();
  const enrolment = await findTermEnrolment(db, tenantId, learner.id, period);
  if (!enrolment) throw assessmentErrors.learnerNotInPeriod();
  const classGroup = await loadClass(db, tenantId, input.institution_id, enrolment.classGroupId);
  if (!actor.canManage && !teachesClass(classGroup, actor)) throw assessmentErrors.notClassTeacher();
  if (period.academicYear.status === "closed") throw academicErrors.yearClosed();

  const row = await upsertReportRemarks(db, {
    tenantId,
    learnerId: learner.id,
    academicPeriodId: period.id,
    conduct: input.conduct,
    interest: input.interest,
    classTeacherRemark: input.class_teacher_remark,
    ...(actor.canManage
      ? { headTeacherRemark: input.head_teacher_remark }
      : {}),
    updatedBy: actor.userId,
  });
  return {
    conduct: row.conduct,
    interest: row.interest,
    class_teacher_remark: row.classTeacherRemark,
    head_teacher_remark: row.headTeacherRemark,
    updated_at: row.updatedAt.toISOString(),
  };
}
