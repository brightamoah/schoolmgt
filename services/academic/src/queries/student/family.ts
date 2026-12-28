import type { FamilySubjectType } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { guardians, learners } from "@athena/database";
import { and, eq, isNull, or, sql } from "drizzle-orm";

/** Columns families may see. Health, identity numbers and staff notes are never read here. */
const familyLearner = {
  columns: {
    id: true,
    institutionId: true,
    firstName: true,
    lastName: true,
    admissionNumber: true,
    photoRef: true,
  },
  with: {
    enrolments: {
      where: { status: "active" },
      orderBy: { enrolledOn: "desc" },
      limit: 1,
      columns: { id: true },
      with: {
        classGroup: {
          columns: { name: true },
        },
      },
    },
  },
} as const;

/** Learners this account looks after as a guardian. */
export async function listGuardianLinks(db: DbClient, tenantId: string, userId: string) {
  return db.query.guardians.findMany({
    where: { tenantId, userId },
    columns: { id: true },
    with: {
      learnerLinks: {
        columns: { relationship: true, isPrimary: true, isFeePayer: true },
        with: { learner: familyLearner },
      },
    },
  });
}

/** The learner whose own account this is. */
export async function findOwnLearner(db: DbClient, tenantId: string, userId: string) {
  const row = await db.query.learners.findFirst({
    where: { tenantId, userId },
    ...familyLearner,
  });
  return row ?? null;
}

export async function findFamilySubject(db: DbClient, tenantId: string, type: FamilySubjectType, id: string) {
  const columns = { firstName: true, lastName: true, userId: true } as const;
  const row = type === "guardian"
    ? await db.query.guardians.findFirst({
        where: { tenantId, id },
        columns,
      })
    : await db.query.learners.findFirst({
        where: { tenantId, id },
        columns,
      });
  return row ?? null;
}

/**
 * Links the record to an account, or unlinks it with `null`. Never takes over a record that
 * already belongs to another account: false means it was not changed.
 */
export async function setFamilyAccount(
  db: DbClient,
  tenantId: string,
  type: FamilySubjectType,
  id: string,
  userId: string | null,
): Promise<boolean> {
  const table = type === "guardian"
    ? guardians
    : learners;
  const rows = await db
    .update(table)
    .set({ userId })
    .where(and(
      eq(table.tenantId, tenantId),
      eq(table.id, id),
      userId
        ? or(isNull(table.userId), eq(table.userId, userId))
        : undefined,
    ))
    .returning({ id: table.id });
  return rows.length > 0;
}

/** The classes a learner is enrolled in now (one per open academic year). */
export async function listLearnerClassIds(db: DbClient, tenantId: string, learnerId: string): Promise<string[]> {
  const rows = await db.query.enrolments.findMany({
    where: { tenantId, learnerId, status: "active" },
    columns: { classGroupId: true },
  });
  return rows.map(row => row.classGroupId);
}

/** Names and addresses of these guardians. */
export async function listGuardianContacts(db: DbClient, tenantId: string, ids: string[]) {
  return db.query.guardians.findMany({
    where: {
      tenantId,
      id: { in: ids },
    },
    columns: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      userId: true,
    },
    orderBy: { lastName: "asc", firstName: "asc", id: "asc" },
  });
}

/** Changes a guardian's address, but only when it still is the wrong one. */
export async function correctGuardianEmail(db: DbClient, tenantId: string, id: string, from: string, to: string) {
  await db
    .update(guardians)
    .set({ email: to })
    .where(and(eq(guardians.tenantId, tenantId), eq(guardians.id, id), eq(sql`lower(${guardians.email})`, from)));
}
