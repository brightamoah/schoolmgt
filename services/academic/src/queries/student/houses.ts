import type { DbClient } from "@athena/database";
import { houses, learners } from "@athena/database";
import { and, count, eq, inArray } from "drizzle-orm";

export type HouseValues = {
  code: string;
  name: string;
  isActive: boolean;
};

/** Houses of an institution by name, with how many current learners belong to each. */
export async function listHouses(db: DbClient, tenantId: string, institutionId: string) {
  const rows = await db.query.houses.findMany({
    where: { tenantId, institutionId },
    orderBy: { name: "asc" },
  });
  if (rows.length === 0) return [];

  // Aggregate: the relational API has no grouped counts.
  const counts = await db
    .select({
      houseId: learners.houseId,
      total: count(),
    })
    .from(learners)
    .where(
      and(
        eq(learners.tenantId, tenantId),
        inArray(learners.houseId, rows.map(row => row.id)),
        inArray(learners.status, ["active", "suspended"]),
      ),
    )
    .groupBy(learners.houseId);
  const byHouse = new Map(counts.map(row => [row.houseId, row.total]));

  return rows.map(row => ({ ...row, learnerCount: byHouse.get(row.id) ?? 0 }));
}

export async function findHouse(db: DbClient, tenantId: string, id: string) {
  const row = await db.query.houses.findFirst({
    where: { tenantId, id },
  });
  return row ?? null;
}

export async function countHouseLearners(db: DbClient, tenantId: string, houseId: string) {
  return db.$count(learners, and(eq(learners.tenantId, tenantId), eq(learners.houseId, houseId)));
}

/** Which of these codes are already used. */
export async function takenHouseCodes(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  codes: string[],
) {
  const rows = await db.query.houses.findMany({
    where: {
      tenantId,
      institutionId,
      code: { in: codes },
    },
    columns: { code: true },
    orderBy: { code: "asc" },
  });
  return rows.map(row => row.code);
}

export async function insertHouses(
  db: DbClient,
  rows: (HouseValues & { tenantId: string; institutionId: string })[],
) {
  return db.insert(houses).values(rows).returning();
}

export async function updateHouse(db: DbClient, tenantId: string, id: string, values: HouseValues) {
  const [row] = await db
    .update(houses)
    .set(values)
    .where(and(eq(houses.tenantId, tenantId), eq(houses.id, id)))
    .returning();
  return row ?? null;
}

export async function deleteHouse(db: DbClient, tenantId: string, id: string) {
  const [row] = await db
    .delete(houses)
    .where(and(eq(houses.tenantId, tenantId), eq(houses.id, id)))
    .returning({ id: houses.id });
  return row ?? null;
}
