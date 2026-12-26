import type { EnrolmentEndStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { classGroups, educationLevels, enrolments } from "@athena/database";
import { and, count, eq, inArray, sql } from "drizzle-orm";

/**
 * Reads a class and locks its row until the transaction ends, so concurrent enrolments into the
 * same class are serialised and the capacity check cannot be raced. `SELECT … FOR UPDATE` is not
 * expressible with the relational API.
 */
export async function lockClass(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .select()
    .from(classGroups)
    .where(and(eq(classGroups.tenantId, tenantId), eq(classGroups.id, id)))
    .for("update");
  return row ?? null;
}

/** The same lock for several classes at once, always in one order so that two imports cannot block each other. */
export async function lockClasses(db: DbClient, tenantId: string, ids: string[]) {
  if (ids.length === 0) return;
  await db
    .select({ id: classGroups.id })
    .from(classGroups)
    .where(and(eq(classGroups.tenantId, tenantId), inArray(classGroups.id, ids)))
    .orderBy(classGroups.id)
    .for("update");
}

/** Active classes with their academic year, for placing many learners at once. */
export async function listClassesWithYear(db: DbClient, tenantId: string, institutionId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return db.query.classGroups.findMany({
    where: {
      tenantId,
      institutionId,
      id: { in: ids },
      status: "active",
    },
    columns: {
      id: true,
      academicYearId: true,
      levelId: true,
      programmeId: true,
      capacity: true,
    },
    with: {
      academicYear: {
        columns: { status: true, startsOn: true },
      },
    },
  });
}

/** Learners in each of these classes now; classes without any are left out. */
export async function countActiveInClasses(db: DbClient, tenantId: string, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: enrolments.classGroupId,
      learners: count(),
    })
    .from(enrolments)
    .where(and(eq(enrolments.tenantId, tenantId), inArray(enrolments.classGroupId, ids), eq(enrolments.status, "active")))
    .groupBy(enrolments.classGroupId);
  return new Map(rows.map(row => [row.id, row.learners]));
}

export async function countActiveInClass(db: DbClient, tenantId: string, classGroupId: string) {
  return db.$count(
    enrolments,
    and(eq(enrolments.tenantId, tenantId), eq(enrolments.classGroupId, classGroupId), eq(enrolments.status, "active")),
  );
}

export async function countClassEnrolments(db: DbClient, tenantId: string, classGroupId: string) {
  return db.$count(enrolments, and(eq(enrolments.tenantId, tenantId), eq(enrolments.classGroupId, classGroupId)));
}

/** Learner ids (of `learnerIds`) that already have an active enrolment in the year. */
export async function learnersEnrolledInYear(
  db: DbClient,
  tenantId: string,
  academicYearId: string,
  learnerIds: string[],
): Promise<Set<string>> {
  if (learnerIds.length === 0) return new Set();
  const rows = await db.query.enrolments.findMany({
    where: {
      tenantId,
      academicYearId,
      status: "active",
      learnerId: { in: learnerIds },
    },
    columns: { learnerId: true },
  });
  return new Set(rows.map(row => row.learnerId));
}

export async function findEnrolment(db: DbClient, tenantId: string, learnerId: string, id: string) {
  const row = await db.query.enrolments.findFirst({
    where: { tenantId, learnerId, id },
  });
  return row ?? null;
}

export type NewEnrolment = {
  tenantId: string;
  institutionId: string;
  learnerId: string;
  academicYearId: string;
  classGroupId: string;
  educationLevelId: string | null;
  programmeId: string | null;
  enrolledOn: string;
};

export async function insertEnrolments(db: DbClient, values: NewEnrolment[]) {
  if (values.length === 0) return [];
  return db.insert(enrolments).values(values).returning({ id: enrolments.id });
}

/** Ends an active enrolment; returns `null` when it was not active any more (someone else won). */
export async function closeEnrolment(
  db: DbClient,
  tenantId: string,
  id: string,
  values: { status: EnrolmentEndStatus | "moved"; leftOn: string; reason: string | null },
) {
  const [row] = await db
    .update(enrolments)
    .set(values)
    .where(and(eq(enrolments.tenantId, tenantId), eq(enrolments.id, id), eq(enrolments.status, "active")))
    .returning({ id: enrolments.id });
  return row ?? null;
}

/**
 * Ends every active enrolment of a learner (they left the school). The leaving date never goes
 * before an enrolment's start date.
 */
export async function closeActiveEnrolments(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  values: { status: EnrolmentEndStatus; leftOn: string; reason: string | null },
) {
  await db
    .update(enrolments)
    .set({
      status: values.status,
      reason: values.reason,
      leftOn: sql`greatest(${values.leftOn}::date, ${enrolments.enrolledOn})`,
    })
    .where(
      and(eq(enrolments.tenantId, tenantId), eq(enrolments.learnerId, learnerId), eq(enrolments.status, "active")),
    );
}

/**
 * Ends the active enrolments these learners have in one class. The leaving date never goes before
 * an enrolment's start date. Returns who really was in the class.
 */
export async function closeClassEnrolments(
  db: DbClient,
  tenantId: string,
  classGroupId: string,
  learnerIds: string[],
  values: { status: EnrolmentEndStatus; leftOn: string },
) {
  if (learnerIds.length === 0) return [];
  return db
    .update(enrolments)
    .set({
      status: values.status,
      leftOn: sql`greatest(${values.leftOn}::date, ${enrolments.enrolledOn})`,
    })
    .where(
      and(
        eq(enrolments.tenantId, tenantId),
        eq(enrolments.classGroupId, classGroupId),
        inArray(enrolments.learnerId, learnerIds),
        eq(enrolments.status, "active"),
      ),
    )
    .returning({ learnerId: enrolments.learnerId });
}

/** Enrolments of a year per class and status, in one aggregate. */
export async function countYearEnrolments(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  academicYearId: string,
) {
  return db
    .select({
      classGroupId: enrolments.classGroupId,
      status: enrolments.status,
      count: count(),
    })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.tenantId, tenantId),
        eq(enrolments.institutionId, institutionId),
        eq(enrolments.academicYearId, academicYearId),
      ),
    )
    .groupBy(enrolments.classGroupId, enrolments.status);
}

/** Active enrolments of a class with the learner's name, for the roster. */
export async function listClassRoster(db: DbClient, tenantId: string, classGroupId: string) {
  const rows = await db.query.enrolments.findMany({
    where: { tenantId, classGroupId, status: "active" },
    columns: { id: true, enrolledOn: true },
    with: {
      learner: {
        columns: {
          id: true,
          admissionNumber: true,
          firstName: true,
          middleName: true,
          lastName: true,
          preferredName: true,
          sex: true,
          status: true,
          photoRef: true,
        },
      },
    },
  });
  return rows.sort((a, b) =>
    a.learner.lastName.localeCompare(b.learner.lastName) || a.learner.firstName.localeCompare(b.learner.firstName));
}

export async function countEnrolledInYear(db: DbClient, tenantId: string, institutionId: string, academicYearId: string) {
  return db.$count(
    enrolments,
    and(
      eq(enrolments.tenantId, tenantId),
      eq(enrolments.institutionId, institutionId),
      eq(enrolments.academicYearId, academicYearId),
      eq(enrolments.status, "active"),
    ),
  );
}

/** Active enrolments of a year per education level (dashboard chart), with the level's name and order. */
export async function countEnrolmentsByLevel(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  academicYearId: string,
) {
  return db
    .select({
      levelId: enrolments.educationLevelId,
      name: educationLevels.name,
      sequence: educationLevels.sequence,
      count: count(),
    })
    .from(enrolments)
    .leftJoin(educationLevels, eq(educationLevels.id, enrolments.educationLevelId))
    .where(
      and(
        eq(enrolments.tenantId, tenantId),
        eq(enrolments.institutionId, institutionId),
        eq(enrolments.academicYearId, academicYearId),
        eq(enrolments.status, "active"),
      ),
    )
    .groupBy(enrolments.educationLevelId, educationLevels.name, educationLevels.sequence)
    .orderBy(educationLevels.sequence);
}
