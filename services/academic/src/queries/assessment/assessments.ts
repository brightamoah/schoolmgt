import type { MarkFlag } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { assessmentMarkCorrections, assessmentMarks, assessments } from "@athena/database";
import { and, eq, inArray, sql } from "drizzle-orm";

const assessmentClassConfig = {
  columns: {
    id: true,
    name: true,
    institutionId: true,
    academicYearId: true,
    levelId: true,
    status: true,
  },
  with: {
    teachers: {
      columns: { userId: true },
    },
    subjectTeachers: {
      columns: { userId: true, courseId: true },
    },
    level: {
      columns: { name: true, stage: true, teachingMode: true },
    },
  },
} as const;

/** A class with what assessment work needs: school, year, level, status and teachers. */
export async function findAssessmentClass(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.classGroups.findFirst({
    where: { tenantId, id },
    ...assessmentClassConfig,
  });
  return row ?? null;
}

export type AssessmentClass = NonNullable<Awaited<ReturnType<typeof findAssessmentClass>>>;

/** The same for every active class of a year in which the user teaches the class or a subject. */
export async function listTaughtClasses(db: DbClient, tenantId: string, academicYearId: string, userId: string) {
  return db.query.classGroups.findMany({
    where: {
      tenantId,
      academicYearId,
      status: "active",
      OR: [
        {
          teachers: { userId },
        },
        {
          subjectTeachers: { userId },
        },
      ],
    },
    ...assessmentClassConfig,
  });
}

/** A term or semester with its year. */
export async function findPeriodWithYear(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.academicPeriods.findFirst({
    where: { tenantId, id },
    columns: {
      id: true,
      name: true,
      sequence: true,
      startsOn: true,
      endsOn: true,
      status: true,
      academicYearId: true,
    },
    with: {
      academicYear: {
        columns: {
          id: true,
          name: true,
          status: true,
          institutionId: true,
        },
      },
    },
  });
  if (!row?.academicYear) return null;
  return { ...row, academicYear: row.academicYear };
}

export type PeriodWithYear = NonNullable<Awaited<ReturnType<typeof findPeriodWithYear>>>;

export async function findCourse(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.courses.findFirst({
    where: { tenantId, id },
    columns: {
      id: true,
      name: true,
      code: true,
      institutionId: true,
      status: true,
    },
  });
  return row ?? null;
}

export async function findComponent(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.assessmentComponents.findFirst({
    where: { tenantId, id },
  });
  return row ?? null;
}

const summaryWith = {
  classGroup: {
    columns: { name: true },
  },
  course: {
    columns: { name: true, code: true },
  },
  period: {
    columns: { name: true },
  },
  component: {
    columns: { name: true, kind: true, weight: true },
  },
} as const;

/** Assessments of a term with their class, subject and component names. */
export async function listAssessments(
  db: DbClient,
  tenantId: string,
  filter: { institutionId: string; academicPeriodId: string; classGroupIds?: string[]; courseId?: string },
) {
  if (filter.classGroupIds && filter.classGroupIds.length === 0) return [];
  return db.query.assessments.findMany({
    where: {
      tenantId,
      institutionId: filter.institutionId,
      academicPeriodId: filter.academicPeriodId,
      ...(filter.classGroupIds
        ? {
            classGroupId: { in: filter.classGroupIds },
          }
        : {}),
      ...(filter.courseId
        ? { courseId: filter.courseId }
        : {}),
    },
    with: summaryWith,
    orderBy: { createdAt: "desc" },
  });
}

export async function findAssessment(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.assessments.findFirst({
    where: { tenantId, id },
    with: summaryWith,
  });
  return row ?? null;
}

export type AssessmentWithNames = NonNullable<Awaited<ReturnType<typeof findAssessment>>>;

/** Mark counts and mean percentage per assessment. Reporting aggregate. */
export async function summariseAssessmentMarks(db: DbClient, tenantId: string, assessmentIds: string[]) {
  if (assessmentIds.length === 0) return [];
  return db
    .select({
      assessmentId: assessmentMarks.assessmentId,
      marked: sql<number>`count(*)::int`,
      averagePercent: sql<string | null>`avg(${assessmentMarks.score} * 100.0 / ${assessments.maxScore})`,
    })
    .from(assessmentMarks)
    .innerJoin(assessments, eq(assessments.id, assessmentMarks.assessmentId))
    .where(and(eq(assessmentMarks.tenantId, tenantId), inArray(assessmentMarks.assessmentId, assessmentIds)))
    .groupBy(assessmentMarks.assessmentId);
}

export type NewAssessment = {
  /** Made on the device that sends it; otherwise the database makes one. */
  id?: string;
  tenantId: string;
  institutionId: string;
  classGroupId: string;
  courseId: string;
  academicPeriodId: string;
  componentId: string;
  title: string;
  maxScore: number;
  heldOn: string | null;
  createdBy: string;
};

/** Null when the ID a device gave it is already used. */
export async function insertAssessment(db: DbClient, values: NewAssessment) {
  const [row] = await db
    .insert(assessments)
    .values(values)
    .onConflictDoNothing({ target: assessments.id })
    .returning({ id: assessments.id });
  return row ?? null;
}

export async function updateAssessment(
  db: DbClient,
  tenantId: string,
  id: string,
  values: { componentId: string; title: string; maxScore: number; heldOn: string | null },
) {
  await db
    .update(assessments)
    .set(values)
    .where(and(eq(assessments.tenantId, tenantId), eq(assessments.id, id)));
}

export async function deleteAssessment(db: DbClient, tenantId: string, id: string) {
  await db.delete(assessments).where(and(eq(assessments.tenantId, tenantId), eq(assessments.id, id)));
}

/** The highest score entered for an assessment (to refuse lowering the maximum below it). */
export async function highestScore(db: DbClient, tenantId: string, assessmentId: string) {
  const [row] = await db
    .select({ highest: sql<string | null>`max(${assessmentMarks.score})` })
    .from(assessmentMarks)
    .where(and(eq(assessmentMarks.tenantId, tenantId), eq(assessmentMarks.assessmentId, assessmentId)));
  return row?.highest === null || row?.highest === undefined
    ? null
    : Number(row.highest);
}

export async function countMarks(db: DbClient, tenantId: string, assessmentId: string) {
  return db.$count(
    assessmentMarks,
    and(eq(assessmentMarks.tenantId, tenantId), eq(assessmentMarks.assessmentId, assessmentId)),
  );
}

/** Every mark of an assessment with the correction history of each. */
export async function listSheetMarks(db: DbClient, tenantId: string, assessmentId: string) {
  return db.query.assessmentMarks.findMany({
    where: { tenantId, assessmentId },
    columns: {
      id: true,
      learnerId: true,
      score: true,
      flag: true,
      comment: true,
    },
    with: {
      corrections: {
        columns: {
          fromScore: true,
          fromFlag: true,
          toScore: true,
          toFlag: true,
          reason: true,
          correctedBy: true,
          correctedAt: true,
        },
        orderBy: { correctedAt: "desc" },
      },
    },
  });
}

/**
 * Claims the next version of an assessment's mark sheet. Returns `null` when someone else saved
 * since the client loaded `expectedVersion`.
 */
export async function advanceAssessment(
  db: DbClient,
  tenantId: string,
  id: string,
  expectedVersion: number,
  values: { status?: "published"; publishedBy?: string; publishedAt?: Date },
) {
  const [row] = await db
    .update(assessments)
    .set({ ...values, version: sql`${assessments.version} + 1` })
    .where(and(eq(assessments.tenantId, tenantId), eq(assessments.id, id), eq(assessments.version, expectedVersion)))
    .returning({ id: assessments.id, version: assessments.version });
  return row ?? null;
}

export type MarkRowValues = {
  learnerId: string;
  score: number | null;
  flag: MarkFlag | null;
  comment: string | null;
};

export async function upsertAssessmentMarks(
  db: DbClient,
  tenantId: string,
  assessmentId: string,
  recordedBy: string,
  marks: MarkRowValues[],
) {
  if (marks.length === 0) return [];
  return db
    .insert(assessmentMarks)
    .values(marks.map(mark => ({
      ...mark,
      tenantId,
      assessmentId,
      recordedBy,
    })))
    .onConflictDoUpdate({
      target: [assessmentMarks.tenantId, assessmentMarks.assessmentId, assessmentMarks.learnerId],
      set: {
        score: sql`excluded.score`,
        flag: sql`excluded.flag`,
        comment: sql`excluded.comment`,
        recordedBy: sql`excluded.recorded_by`,
        updatedAt: new Date(),
      },
    })
    .returning({ id: assessmentMarks.id, learnerId: assessmentMarks.learnerId });
}

export async function deleteAssessmentMarks(db: DbClient, tenantId: string, assessmentId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return;
  await db
    .delete(assessmentMarks)
    .where(and(
      eq(assessmentMarks.tenantId, tenantId),
      eq(assessmentMarks.assessmentId, assessmentId),
      inArray(assessmentMarks.learnerId, learnerIds),
    ));
}

export type NewMarkCorrection = {
  tenantId: string;
  markId: string;
  fromScore: number | null;
  fromFlag: MarkFlag | null;
  toScore: number | null;
  toFlag: MarkFlag | null;
  reason: string;
  correctedBy: string;
};

export async function insertMarkCorrections(db: DbClient, values: NewMarkCorrection[]) {
  if (values.length === 0) return;
  await db.insert(assessmentMarkCorrections).values(values);
}

/** Assessments of a class and term with the course and component (for results). */
export async function listClassTermAssessments(db: DbClient, tenantId: string, classGroupId: string, academicPeriodId: string) {
  return db.query.assessments.findMany({
    where: { tenantId, classGroupId, academicPeriodId },
    columns: {
      id: true,
      courseId: true,
      componentId: true,
      maxScore: true,
      status: true,
    },
    with: {
      course: {
        columns: { id: true, name: true, code: true },
      },
    },
  });
}

/** Scores and flags of the given assessments. */
export async function listMarksOf(db: DbClient, tenantId: string, assessmentIds: string[]) {
  if (assessmentIds.length === 0) return [];
  return db.query.assessmentMarks.findMany({
    where: {
      tenantId,
      assessmentId: { in: assessmentIds },
    },
    columns: {
      assessmentId: true,
      learnerId: true,
      score: true,
      flag: true,
      comment: true,
    },
  });
}

/** Classes of a year the user teaches (for list filters). */
export async function listTeacherClassIds(db: DbClient, tenantId: string, userId: string) {
  const rows = await db.query.classTeachers.findMany({
    where: { tenantId, userId },
    columns: { classGroupId: true },
  });
  return rows.map(row => row.classGroupId);
}

/** The subjects the user teaches, per class. */
export async function listTaughtSubjects(db: DbClient, tenantId: string, userId: string) {
  return db.query.subjectTeachers.findMany({
    where: { tenantId, userId },
    columns: { classGroupId: true, courseId: true },
  });
}
