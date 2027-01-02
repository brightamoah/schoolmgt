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
      photoRef: true,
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

/** Each learner's class during a term (the latest enrolment overlapping it), by learner id. */
export async function findTermClasses(
  db: DbClient,
  tenantId: string,
  learnerIds: string[],
  term: { academicYearId: string; startsOn: string; endsOn: string },
): Promise<Map<string, string>> {
  if (learnerIds.length === 0) return new Map();
  const rows = await db.query.enrolments.findMany({
    where: {
      tenantId,
      learnerId: { in: learnerIds },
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
    columns: { learnerId: true, classGroupId: true },
    // The latest comes last, so it wins in the map.
    orderBy: { enrolledOn: "asc" },
  });
  return new Map(rows.map(row => [row.learnerId, row.classGroupId]));
}

/** `findReportLearner` for a whole class. */
export async function listReportLearners(db: DbClient, tenantId: string, learnerIds: string[]) {
  if (learnerIds.length === 0) return [];
  return db.query.learners.findMany({
    where: {
      tenantId,
      id: { in: learnerIds },
    },
    columns: {
      id: true,
      institutionId: true,
      admissionNumber: true,
      firstName: true,
      middleName: true,
      lastName: true,
      preferredName: true,
      sex: true,
      photoRef: true,
    },
    orderBy: { lastName: "asc", firstName: "asc", id: "asc" },
  });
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
