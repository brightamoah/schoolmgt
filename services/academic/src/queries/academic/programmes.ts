import type { CatalogStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { classGroups, programmes } from "@athena/database";
import { and, eq, ne } from "drizzle-orm";

export type ProgrammeValues = {
  code: string;
  name: string;
  description: string | null;
  award: string | null;
  durationPeriods: number | null;
  creditsRequired: string | null;
  status: CatalogStatus;
};

export async function listProgrammes(db: DbClient, tenantId: string, institutionId: string) {
  return db.query.programmes.findMany({
    where: { tenantId, institutionId },
    orderBy: { name: "asc" },
  });
}

export async function findProgramme(db: DbClient, tenantId: string, id: string) {
  const programme = await db.query.programmes.findFirst({
    where: { tenantId, id },
  });
  return programme ?? null;
}

/** Which of these codes are already used. */
export async function takenProgrammeCodes(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  codes: string[],
) {
  const rows = await db.query.programmes.findMany({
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

export async function insertProgrammes(
  db: DbClient,
  rows: (ProgrammeValues & { tenantId: string; institutionId: string })[],
) {
  return db.insert(programmes).values(rows).returning();
}

export async function updateProgramme(db: DbClient, tenantId: string, id: string, values: ProgrammeValues) {
  const [programme] = await db
    .update(programmes)
    .set(values)
    .where(and(eq(programmes.tenantId, tenantId), eq(programmes.id, id)))
    .returning();
  return programme ?? null;
}

export async function countProgrammeClasses(db: DbClient, tenantId: string, programmeId: string) {
  return db.$count(
    classGroups,
    and(eq(classGroups.tenantId, tenantId), eq(classGroups.programmeId, programmeId)),
  );
}

export async function countOpenProgrammes(db: DbClient, tenantId: string, institutionId: string) {
  return db.$count(
    programmes,
    and(
      eq(programmes.tenantId, tenantId),
      eq(programmes.institutionId, institutionId),
      ne(programmes.status, "archived"),
    ),
  );
}

export async function deleteProgramme(db: DbClient, tenantId: string, id: string) {
  const [programme] = await db
    .delete(programmes)
    .where(and(eq(programmes.tenantId, tenantId), eq(programmes.id, id)))
    .returning({ id: programmes.id });
  return programme ?? null;
}

/** Inserts many programmes; codes the institution already uses are skipped, not overwritten. */
export async function insertProgrammesSkippingExisting(
  db: DbClient,
  rows: Array<ProgrammeValues & { tenantId: string; institutionId: string }>,
) {
  if (rows.length === 0) return [];
  return db
    .insert(programmes)
    .values(rows)
    .onConflictDoNothing({
      target: [programmes.tenantId, programmes.institutionId, programmes.code],
    })
    .returning();
}
