import type { GuardianRelationship, GuardianValues } from "@athena/contracts";
import type { DatabaseTransaction, DbClient } from "@athena/database";
import { acrossSchools, guardians, learnerGuardians } from "@athena/database";
import { and, eq, ne } from "drizzle-orm";

export type LinkFlags = {
  relationship: GuardianRelationship;
  isPrimary: boolean;
  isEmergencyContact: boolean;
  isFeePayer: boolean;
  canPickUp: boolean;
  livesWith: boolean;
};

function guardianColumns(values: GuardianValues) {
  return {
    title: values.title,
    firstName: values.first_name,
    lastName: values.last_name,
    phone: values.phone,
    altPhone: values.alt_phone,
    email: values.email,
    occupation: values.occupation,
    address: values.address,
    preferredLanguage: values.preferred_language,
  };
}

/**
 * Guardians have no school of their own: people see those of a learner they may see. Row-level security hides
 * the links to learners of other schools.
 */
const ofVisibleLearner = {
  learnerLinks: true,
} as const;

export async function findGuardian(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.guardians.findFirst({
    where: { tenantId, id, ...ofVisibleLearner },
  });
  return row ?? null;
}

/** Guardians whose main or second phone is `phone` (E.164), with the learners they look after. */
export async function findGuardiansByPhone(db: DbClient, tenantId: string, phone: string) {
  return db.query.guardians.findMany({
    where: {
      tenantId,
      ...ofVisibleLearner,
      OR: [
        { phone },
        { altPhone: phone },
      ],
    },
    orderBy: { lastName: "asc", firstName: "asc" },
    limit: 10,
    with: {
      learnerLinks: {
        columns: {},
        with: {
          learner: {
            columns: {
              id: true,
              firstName: true,
              lastName: true,
              admissionNumber: true,
            },
          },
        },
      },
    },
  });
}

/** Guardians whose main phone is one of these (E.164). */
export async function listGuardiansByPhones(db: DbClient, tenantId: string, phones: string[]) {
  if (phones.length === 0) return [];
  return db.query.guardians.findMany({
    where: {
      tenantId,
      ...ofVisibleLearner,
      phone: { in: phones },
    },
    columns: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function insertGuardians(db: DbClient, tenantId: string, values: GuardianValues[]) {
  if (values.length === 0) return [];
  return db
    .insert(guardians)
    .values(values.map(value => ({
      tenantId,
      ...guardianColumns(value),
    })))
    .returning({
      id: guardians.id,
      firstName: guardians.firstName,
      lastName: guardians.lastName,
      phone: guardians.phone,
    });
}

export async function insertLinks(
  db: DbClient,
  values: (LinkFlags & { tenantId: string; learnerId: string; guardianId: string })[],
) {
  if (values.length > 0) await db.insert(learnerGuardians).values(values);
}

export async function insertGuardian(db: DbClient, tenantId: string, values: GuardianValues) {
  const [row] = await db
    .insert(guardians)
    .values({
      tenantId,
      ...guardianColumns(values),
    })
    .returning({ id: guardians.id });
  if (!row) throw new Error("Guardian insert returned no row.");
  return row;
}

export async function updateGuardian(db: DbClient, tenantId: string, id: string, values: GuardianValues) {
  const [row] = await db
    .update(guardians)
    .set(guardianColumns(values))
    .where(and(eq(guardians.tenantId, tenantId), eq(guardians.id, id)))
    .returning({ id: guardians.id });
  return row ?? null;
}

/** Changes only these details of a guardian. */
export async function changeGuardian(
  db: DbClient,
  tenantId: string,
  id: string,
  values: Partial<ReturnType<typeof guardianColumns>>,
) {
  await db.update(guardians).set(values).where(and(eq(guardians.tenantId, tenantId), eq(guardians.id, id)));
}

export async function changeRelationship(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  guardianId: string,
  relationship: GuardianRelationship,
) {
  await db
    .update(learnerGuardians)
    .set({ relationship })
    .where(
      and(
        eq(learnerGuardians.tenantId, tenantId),
        eq(learnerGuardians.learnerId, learnerId),
        eq(learnerGuardians.guardianId, guardianId),
      ),
    );
}

/** Removes a guardian nobody links to any more and who has no portal account. */
export async function deleteGuardianIfUnused(db: DatabaseTransaction, tenantId: string, id: string) {
  // A brother or sister at another school still needs the record, even if this person cannot see them.
  const links = await acrossSchools(db, () => db.$count(
    learnerGuardians,
    and(eq(learnerGuardians.tenantId, tenantId), eq(learnerGuardians.guardianId, id)),
  ));
  if (links > 0) return;
  const guardian = await db.query.guardians.findFirst({
    where: { tenantId, id },
    columns: { userId: true },
  });
  if (!guardian || guardian.userId) return;
  await db.delete(guardians).where(and(eq(guardians.tenantId, tenantId), eq(guardians.id, id)));
}

export async function findLink(db: DbClient, tenantId: string, learnerId: string, guardianId: string) {
  const row = await db.query.learnerGuardians.findFirst({
    where: { tenantId, learnerId, guardianId },
  });
  return row ?? null;
}

export async function countLinks(db: DbClient, tenantId: string, learnerId: string) {
  return db.$count(
    learnerGuardians,
    and(eq(learnerGuardians.tenantId, tenantId), eq(learnerGuardians.learnerId, learnerId)),
  );
}

/** Drops the primary flag from the learner's guardians except `keepGuardianId` (one primary per learner). */
export async function clearPrimary(db: DbClient, tenantId: string, learnerId: string, keepGuardianId?: string) {
  await db
    .update(learnerGuardians)
    .set({ isPrimary: false })
    .where(
      and(
        eq(learnerGuardians.tenantId, tenantId),
        eq(learnerGuardians.learnerId, learnerId),
        keepGuardianId
          ? ne(learnerGuardians.guardianId, keepGuardianId)
          : undefined,
        eq(learnerGuardians.isPrimary, true),
      ),
    );
}

export async function insertLink(
  db: DbClient,
  values: LinkFlags & { tenantId: string; learnerId: string; guardianId: string },
) {
  const [row] = await db.insert(learnerGuardians).values(values).returning({ id: learnerGuardians.id });
  if (!row) throw new Error("Guardian link insert returned no row.");
  return row;
}

export async function updateLink(
  db: DbClient,
  tenantId: string,
  learnerId: string,
  guardianId: string,
  values: LinkFlags,
) {
  const [row] = await db
    .update(learnerGuardians)
    .set(values)
    .where(
      and(
        eq(learnerGuardians.tenantId, tenantId),
        eq(learnerGuardians.learnerId, learnerId),
        eq(learnerGuardians.guardianId, guardianId),
      ),
    )
    .returning({ id: learnerGuardians.id });
  return row ?? null;
}

export async function deleteLink(db: DbClient, tenantId: string, learnerId: string, guardianId: string) {
  const [row] = await db
    .delete(learnerGuardians)
    .where(
      and(
        eq(learnerGuardians.tenantId, tenantId),
        eq(learnerGuardians.learnerId, learnerId),
        eq(learnerGuardians.guardianId, guardianId),
      ),
    )
    .returning({ id: learnerGuardians.id });
  return row ?? null;
}

/** Holds the guardian until the transaction ends. */
export async function lockGuardian(db: DbClient, tenantId: string, id: string) {
  await db.select({ id: guardians.id }).from(guardians).where(and(eq(guardians.tenantId, tenantId), eq(guardians.id, id))).for("update");
}

export async function findLinkDetails(db: DbClient, tenantId: string, learnerId: string, guardianId: string) {
  const row = await db.query.learnerGuardians.findFirst({
    where: { tenantId, learnerId, guardianId },
    with: { guardian: true },
  });
  return row ?? null;
}
