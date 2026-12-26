import type { DbClient } from "@athena/database";
import { activities } from "@athena/database";
import { and, eq } from "drizzle-orm";

export type ActivityValues = Pick<
  typeof activities.$inferSelect,
  | "title"
  | "description"
  | "category"
  | "audience"
  | "startsOn"
  | "endsOn"
  | "startsAt"
  | "endsAt"
  | "location"
  | "classGroupId"
  | "repeatUntil"
>;

/** What a family may see: activities for everyone, of the whole school or their child's classes. */
export type FamilyActivityScope = { classGroupIds: string[] };

/** Activities that may happen between two dates; weekly repeats are expanded by the caller. */
export async function listActivities(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  range: { from: string; to: string },
  family?: FamilyActivityScope,
) {
  return db.query.activities.findMany({
    where: {
      tenantId,
      institutionId,
      startsOn: { lte: range.to },
      AND: [
        {
          OR: [
            {
              endsOn: { gte: range.from },
            },
            {
              repeatUntil: { gte: range.from },
            },
          ],
        },
        family
          ? {
              audience: "everyone",
              OR: [
                {
                  classGroupId: { isNull: true },
                },
                {
                  classGroupId: { in: family.classGroupIds },
                },
              ],
            }
          : {},
      ],
    },
    with: {
      classGroup: {
        columns: { name: true },
      },
    },
    orderBy: { startsOn: "asc", startsAt: "asc" },
    limit: 1000,
  });
}

export async function findActivity(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.activities.findFirst({
    where: { tenantId, id },
    with: {
      classGroup: {
        columns: { name: true },
      },
    },
  });
  return row ?? null;
}

export async function insertActivity(
  db: DbClient,
  values: ActivityValues & { tenantId: string; institutionId: string; createdByUserId: string },
) {
  const [row] = await db.insert(activities).values(values).returning({ id: activities.id });
  return row!;
}

export async function insertHolidays(db: DbClient, rows: (typeof activities.$inferInsert)[]) {
  if (rows.length > 0) await db.insert(activities).values(rows);
}

export async function updateActivity(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  id: string,
  values: ActivityValues,
) {
  const [row] = await db
    .update(activities)
    .set(values)
    .where(and(
      eq(activities.tenantId, tenantId),
      eq(activities.institutionId, institutionId),
      eq(activities.id, id),
    ))
    .returning({ id: activities.id });
  return row ?? null;
}

export async function deleteActivity(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .delete(activities)
    .where(and(eq(activities.tenantId, tenantId), eq(activities.id, id)))
    .returning({ id: activities.id });
  return row ?? null;
}
