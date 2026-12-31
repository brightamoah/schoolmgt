import type { DbClient } from "@athena/database";
import { staffRoles } from "@athena/contracts";
import { memberships, positionHolders, positions } from "@athena/database";
import { and, eq, inArray, isNull, max } from "drizzle-orm";

export type PositionValues = {
  title: string;
  department: string | null;
  institutionId: string | null;
  parentId: string | null;
};

/** The whole chart. People who left or were disabled no longer hold their position. */
export async function listPositions(db: DbClient, tenantId: string) {
  return db.query.positions.findMany({
    where: { tenantId },
    with: {
      holders: {
        where: {
          user: {
            status: "active",
            memberships: {
              tenantId,
              status: "active",
              role: {
                in: [...staffRoles],
              },
            },
          },
        },
        columns: { userId: true },
        with: {
          user: {
            columns: { name: true },
          },
        },
      },
    },
    orderBy: { sequence: "asc", title: "asc" },
  });
}

/** Locks the chart so two moves at once cannot build a cycle. Row locks need the query builder. */
export async function lockPositions(db: DbClient, tenantId: string) {
  return db
    .select({ id: positions.id, parent_id: positions.parentId, institution_id: positions.institutionId })
    .from(positions)
    .where(eq(positions.tenantId, tenantId))
    .for("update");
}

export async function nextPositionSequence(db: DbClient, tenantId: string, parentId: string | null) {
  // Aggregate: the relational API has no max().
  const [row] = await db
    .select({
      last: max(positions.sequence),
    })
    .from(positions)
    .where(and(
      eq(positions.tenantId, tenantId),
      parentId
        ? eq(positions.parentId, parentId)
        : isNull(positions.parentId),
    ));
  return (row?.last ?? 0) + 1;
}

export async function insertPosition(db: DbClient, values: PositionValues & { tenantId: string; sequence: number }) {
  const [row] = await db.insert(positions).values(values).returning({ id: positions.id });
  return row!;
}

export async function updatePosition(
  db: DbClient,
  tenantId: string,
  id: string,
  values: Partial<PositionValues> & { sequence?: number },
) {
  await db
    .update(positions)
    .set(values)
    .where(and(eq(positions.tenantId, tenantId), eq(positions.id, id)));
}

/** Hands the children of a position to its own parent, then deletes it. */
export async function deletePosition(db: DbClient, tenantId: string, id: string, parentId: string | null) {
  await db
    .update(positions)
    .set({ parentId })
    .where(and(eq(positions.tenantId, tenantId), eq(positions.parentId, id)));
  await db.delete(positions).where(and(eq(positions.tenantId, tenantId), eq(positions.id, id)));
}

export async function replacePositionHolders(db: DbClient, tenantId: string, positionId: string, userIds: string[]) {
  await db.delete(positionHolders).where(and(
    eq(positionHolders.tenantId, tenantId),
    eq(positionHolders.positionId, positionId),
  ));
  if (userIds.length > 0) {
    await db.insert(positionHolders).values(userIds.map(userId => ({ tenantId, positionId, userId })));
  }
}

/** How many of these people are active staff of the tenant. */
export async function countActiveStaff(db: DbClient, tenantId: string, userIds: string[]) {
  if (userIds.length === 0) return 0;
  return db.$count(memberships, and(
    eq(memberships.tenantId, tenantId),
    eq(memberships.status, "active"),
    inArray(memberships.role, [...staffRoles]),
    inArray(memberships.userId, userIds),
  ));
}
