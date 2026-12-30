import type { ComponentScore } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { reportRemarks, resultPublications, subjectResults } from "@athena/database";
import { and, eq, sql } from "drizzle-orm";

export async function findPublication(db: DbClient, tenantId: string, classGroupId: string, academicPeriodId: string) {
  const row = await db.query.resultPublications.findFirst({
    where: { tenantId, classGroupId, academicPeriodId },
  });
  return row ?? null;
}

/** Which of the given classes have published their results of a term. */
export async function listPublishedClassIds(db: DbClient, tenantId: string, classGroupIds: string[], academicPeriodId: string) {
  if (classGroupIds.length === 0) return [];
  const rows = await db.query.resultPublications.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      academicPeriodId,
      status: "published",
    },
    columns: { classGroupId: true },
  });
  return rows.map(row => row.classGroupId);
}

/** A published class's frozen results with the scheme used. */
export async function listSubjectResults(db: DbClient, tenantId: string, publicationId: string) {
  return db.query.subjectResults.findMany({
    where: { tenantId, publicationId },
    with: {
      course: {
        columns: { id: true, name: true, code: true },
      },
    },
  });
}

export type NewSubjectResult = {
  learnerId: string;
  courseId: string;
  components: ComponentScore[];
  total: number | null;
  complete: boolean;
  grade: string | null;
  gradePoint: number | null;
  remark: string | null;
  isPass: boolean | null;
  position: number | null;
};

/**
 * Publishes a class's results: creates or updates the publication row, replaces the snapshot.
 * Runs in the caller's transaction.
 */
export async function savePublication(
  db: DbClient,
  values: {
    tenantId: string;
    institutionId: string;
    classGroupId: string;
    academicPeriodId: string;
    schemeId: string | null;
    showPositions: boolean;
    publishedBy: string;
  },
  results: NewSubjectResult[],
) {
  const now = new Date();
  const [publication] = await db
    .insert(resultPublications)
    .values({ ...values, status: "published", publishedAt: now })
    .onConflictDoUpdate({
      target: [resultPublications.tenantId, resultPublications.classGroupId, resultPublications.academicPeriodId],
      set: {
        status: "published",
        schemeId: values.schemeId,
        showPositions: values.showPositions,
        publishedBy: values.publishedBy,
        publishedAt: now,
        updatedAt: now,
      },
    })
    .returning({ id: resultPublications.id });

  await db
    .delete(subjectResults)
    .where(and(eq(subjectResults.tenantId, values.tenantId), eq(subjectResults.publicationId, publication!.id)));
  if (results.length > 0) {
    await db.insert(subjectResults).values(results.map(result => ({
      ...result,
      tenantId: values.tenantId,
      publicationId: publication!.id,
    })));
  }
  return publication!;
}

/** Back to draft: removes the snapshot so marks can change again. */
export async function reopenPublication(db: DbClient, tenantId: string, id: string) {
  await db.delete(subjectResults).where(and(eq(subjectResults.tenantId, tenantId), eq(subjectResults.publicationId, id)));
  await db
    .update(resultPublications)
    .set({ status: "draft", publishedAt: null, publishedBy: null })
    .where(and(eq(resultPublications.tenantId, tenantId), eq(resultPublications.id, id)));
}

/** Published terms of the given classes (to list which report cards exist). */
export async function listPublishedPeriods(db: DbClient, tenantId: string, classGroupIds: string[]) {
  if (classGroupIds.length === 0) return [];
  return db.query.resultPublications.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      status: "published",
    },
    columns: { classGroupId: true, academicPeriodId: true, publishedAt: true },
  });
}

/** The latest published term a learner has results in. */
export async function findLatestPublishedForLearner(db: DbClient, tenantId: string, learnerId: string) {
  const rows = await db.query.subjectResults.findMany({
    where: {
      tenantId,
      learnerId,
      publication: { status: "published" },
    },
    columns: { id: true },
    with: {
      publication: {
        columns: { academicPeriodId: true, classGroupId: true, publishedAt: true },
      },
    },
  });
  return rows
    .map(row => row.publication)
    .sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0))[0] ?? null;
}

export async function listReportRemarks(db: DbClient, tenantId: string, learnerIds: string[], academicPeriodId: string) {
  if (learnerIds.length === 0) return [];
  return db.query.reportRemarks.findMany({
    where: {
      tenantId,
      academicPeriodId,
      learnerId: { in: learnerIds },
    },
  });
}

export async function findReportRemarks(db: DbClient, tenantId: string, learnerId: string, academicPeriodId: string) {
  const row = await db.query.reportRemarks.findFirst({
    where: { tenantId, learnerId, academicPeriodId },
  });
  return row ?? null;
}

export async function upsertReportRemarks(
  db: DbClient,
  values: {
    tenantId: string;
    learnerId: string;
    academicPeriodId: string;
    conduct: string | null;
    interest: string | null;
    classTeacherRemark: string | null;
    headTeacherRemark?: string | null;
    updatedBy: string;
  },
) {
  const { tenantId: _tenant, learnerId: _learner, academicPeriodId: _period, ...changes } = values;
  const [row] = await db
    .insert(reportRemarks)
    .values(values)
    .onConflictDoUpdate({
      target: [reportRemarks.tenantId, reportRemarks.learnerId, reportRemarks.academicPeriodId],
      set: { ...changes, updatedAt: sql`now()` },
    })
    .returning();
  return row!;
}
