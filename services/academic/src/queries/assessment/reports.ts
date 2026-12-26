import type { DbClient } from "@athena/database";

/** The learner with the fields a report card prints. */
export async function findReportLearner(db: DbClient, tenantId: string, learnerId: string) {
  const row = await db.query.learners.findFirst({
    where: { tenantId, id: learnerId },
    columns: {
      id: true,
      institutionId: true,
      admissionNumber: true,
      firstName: true,
      middleName: true,
      lastName: true,
      preferredName: true,
      sex: true,
    },
  });
  return row ?? null;
}

/** The class a learner was in during a term (the latest enrolment overlapping it). */
export async function findTermEnrolment(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  term: { academicYearId: string; startsOn: string; endsOn: string },
) {
  const row = await db.query.enrolments.findFirst({
    where: {
      tenantId,
      learnerId,
      academicYearId: term.academicYearId,
      enrolledOn: { lte: term.endsOn },
      OR: [
        {
          leftOn: { isNull: true },
        },
        {
          leftOn: { gt: term.startsOn },
        },
      ],
    },
    columns: { classGroupId: true },
    orderBy: { enrolledOn: "desc" },
  });
  return row ?? null;
}

/** The latest enrolment of a learner, for picking a default term. */
export async function findLatestLearnerEnrolment(db: DbClient, tenantId: string, learnerId: string) {
  const row = await db.query.enrolments.findFirst({
    where: { tenantId, learnerId },
    columns: { academicYearId: true, classGroupId: true },
    orderBy: { enrolledOn: "desc" },
  });
  return row ?? null;
}

/** Terms of a year in order. */
export async function listYearPeriods(db: DbClient, tenantId: string, academicYearId: string) {
  return db.query.academicPeriods.findMany({
    where: { tenantId, academicYearId },
    columns: {
      id: true,
      name: true,
      sequence: true,
      startsOn: true,
      endsOn: true,
    },
    orderBy: { sequence: "asc" },
  });
}

/** The first term of the school that starts after `date` ("next term begins"). */
export async function findNextPeriod(db: DbClient, tenantId: string, institutionId: string, date: string) {
  const row = await db.query.academicPeriods.findFirst({
    where: {
      tenantId,
      startsOn: { gt: date },
      academicYear: { institutionId },
    },
    columns: { startsOn: true },
    orderBy: { startsOn: "asc" },
  });
  return row ?? null;
}

/** Learners who were in each of the given classes at any time in a date range. */
export async function listClassMembersInRange(
  db: DbClient,
  tenantId: string,
  classGroupIds: string[],
  from: string,
  to: string,
) {
  if (classGroupIds.length === 0) return [];
  return db.query.enrolments.findMany({
    where: {
      tenantId,
      classGroupId: { in: classGroupIds },
      enrolledOn: { lte: to },
      OR: [
        {
          leftOn: { isNull: true },
        },
        {
          leftOn: { gt: from },
        },
      ],
    },
    columns: { classGroupId: true, learnerId: true },
  });
}
