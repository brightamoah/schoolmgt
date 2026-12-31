import type { DbClient } from "@athena/database";
import { memberships } from "@athena/database";
import { and, eq, inArray, sql } from "drizzle-orm";

/** Every school of the tenant, whatever its status. */
export async function listSchoolIds(db: DbClient, tenantId: string): Promise<string[]> {
  const rows = await db.query.institutions.findMany({
    where: { tenantId },
    columns: { id: true },
    orderBy: { createdAt: "asc", id: "asc" },
  });
  return rows.map(row => row.id);
}

export async function listSchoolNames(db: DbClient, tenantId: string): Promise<{ id: string; name: string }[]> {
  return db.query.institutions.findMany({
    where: { tenantId },
    columns: { id: true, name: true },
    orderBy: { createdAt: "asc", id: "asc" },
  });
}

/**
 * Lists families under the schools of their learners. Never staff: a parent who also works here must not get
 * staff access to their child's school this way.
 */
export async function addFamilySchools(db: DbClient, tenantId: string, userIds: string[], institutionIds: string[]) {
  if (userIds.length === 0 || institutionIds.length === 0) return;
  const added = sql`array[${sql.join(institutionIds.map(id => sql`${id}::uuid`), sql`, `)}]`;
  await db
    .update(memberships)
    .set({
      institutionIds: sql`(select array_agg(distinct school) from unnest(${memberships.institutionIds} || ${added}) as school)`,
    })
    .where(and(
      eq(memberships.tenantId, tenantId),
      inArray(memberships.userId, userIds),
      inArray(memberships.role, ["guardian", "learner"]),
    ));
}
