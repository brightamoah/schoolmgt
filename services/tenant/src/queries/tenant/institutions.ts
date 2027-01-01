import type { ModuleKey } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { campuses, institutions, invitations, memberships } from "@athena/database";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

export type InstitutionValues = Omit<
  typeof institutions.$inferInsert,
  "id" | "tenantId" | "createdAt" | "updatedAt"
>;

export type CampusValues = Omit<
  typeof campuses.$inferInsert,
  "id" | "tenantId" | "institutionId" | "createdAt" | "updatedAt"
>;

const campusOrder = { isMain: "desc", name: "asc" } as const;

/** Every institution of the tenant by name, each with its campuses (main campus first). */
export async function listInstitutions(db: DbClient, tenantId: string) {
  return db.query.institutions.findMany({
    where: { tenantId },
    with: {
      tenant: {
        columns: { blockedModules: true },
      },
      campuses: {
        where: { tenantId },
        orderBy: campusOrder,
      },
    },
    orderBy: { name: "asc" },
  });
}

export async function findInstitution(db: DbClient, tenantId: string, institutionId: string) {
  const institution = await db.query.institutions.findFirst({
    where: { id: institutionId, tenantId },
    with: {
      tenant: {
        columns: { blockedModules: true },
      },
      campuses: {
        where: { tenantId },
        orderBy: campusOrder,
      },
    },
  });

  return institution ?? null;
}

/**
 * Locks one institution row for the rest of the transaction so campus writes (main-campus
 * changes in particular) are serialized per institution. Returns `null` when it is not the
 * tenant's.
 */
export async function lockInstitution(db: DbClient, tenantId: string, institutionId: string) {
  const [institution] = await db
    .select({ id: institutions.id, status: institutions.status })
    .from(institutions)
    .where(and(eq(institutions.tenantId, tenantId), eq(institutions.id, institutionId)))
    .for("update");

  return institution ?? null;
}

/** Active institutions of the tenant other than `excludeId`. */
export async function countOtherActiveInstitutions(
  db: DbClient,
  tenantId: string,
  excludeId: string,
): Promise<number> {
  return db.$count(
    institutions,
    and(
      eq(institutions.tenantId, tenantId),
      eq(institutions.status, "active"),
      ne(institutions.id, excludeId),
    ),
  );
}

export async function insertInstitution(db: DbClient, tenantId: string, values: InstitutionValues) {
  const [institution] = await db
    .insert(institutions)
    .values({ ...values, tenantId })
    .returning();

  if (!institution) throw new Error("Institution insert returned no row.");
  return institution;
}

/**
 * People invited before the organisation had a school get its first one. In the same transaction as the school,
 * so nobody is left without any.
 */
export async function assignFirstSchool(db: DbClient, tenantId: string, institutionId: string): Promise<void> {
  if (await db.$count(institutions, eq(institutions.tenantId, tenantId)) !== 1) return;
  await db
    .update(memberships)
    .set({
      institutionIds: [institutionId],
    })
    .where(and(
      eq(memberships.tenantId, tenantId),
      ne(memberships.role, "tenant_admin"),
      eq(memberships.institutionIds, sql`'{}'`),
    ));
  await db
    .update(invitations)
    .set({
      institutionIds: [institutionId],
    })
    .where(and(
      eq(invitations.tenantId, tenantId),
      ne(invitations.role, "tenant_admin"),
      isNull(invitations.acceptedAt),
      isNull(invitations.revokedAt),
      eq(invitations.institutionIds, sql`'{}'`),
    ));
}

export async function updateInstitution(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  values: InstitutionValues,
) {
  const [institution] = await db
    .update(institutions)
    .set(values)
    .where(and(eq(institutions.tenantId, tenantId), eq(institutions.id, institutionId)))
    .returning({ id: institutions.id });

  return institution ?? null;
}

export async function setDisabledModules(db: DbClient, tenantId: string, institutionId: string, modules: ModuleKey[]) {
  await db
    .update(institutions)
    .set({ disabledModules: modules })
    .where(and(eq(institutions.tenantId, tenantId), eq(institutions.id, institutionId)));
}

export async function findCampus(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  campusId: string,
) {
  const campus = await db.query.campuses.findFirst({
    where: { id: campusId, institutionId, tenantId },
  });

  return campus ?? null;
}

export async function insertCampus(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  values: CampusValues,
) {
  const [campus] = await db
    .insert(campuses)
    .values({ ...values, tenantId, institutionId })
    .returning();

  if (!campus) throw new Error("Campus insert returned no row.");
  return campus;
}

export async function updateCampus(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  campusId: string,
  values: CampusValues,
) {
  const [campus] = await db
    .update(campuses)
    .set(values)
    .where(
      and(
        eq(campuses.tenantId, tenantId),
        eq(campuses.institutionId, institutionId),
        eq(campuses.id, campusId),
      ),
    )
    .returning();

  return campus ?? null;
}

/** Clears the main flag on every campus of the institution except `keepCampusId`. */
export async function clearMainCampus(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  keepCampusId?: string,
): Promise<void> {
  const filters = [
    eq(campuses.tenantId, tenantId),
    eq(campuses.institutionId, institutionId),
    eq(campuses.isMain, true),
  ];
  if (keepCampusId) filters.push(ne(campuses.id, keepCampusId));

  await db
    .update(campuses)
    .set({ isMain: false })
    .where(and(...filters));
}
