import type { PeriodKind, PeriodStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import {
  academicPeriods,
  assessments,
  feeStructures,
  registers,
  reportRemarks,
  resultPublications,
  timetableEntries,
} from "@athena/database";
import { and, eq, inArray, ne, sql } from "drizzle-orm";

type PeriodValues = {
  kind: PeriodKind;
  name: string;
  startsOn: string;
  endsOn: string;
};

export async function listYearPeriods(db: DbClient, tenantId: string, academicYearId: string) {
  return db.query.academicPeriods.findMany({
    where: { tenantId, academicYearId },
    orderBy: { startsOn: "asc" },
  });
}

export async function findPeriod(db: DbClient, tenantId: string, academicYearId: string, id: string) {
  const period = await db.query.academicPeriods.findFirst({
    where: { tenantId, academicYearId, id },
  });
  return period ?? null;
}

/** Next free sequence number of a year (max + 1). Call with the year row locked. */
export async function nextPeriodSequence(db: DbClient, tenantId: string, academicYearId: string) {
  const last = await db.query.academicPeriods.findFirst({
    where: { tenantId, academicYearId },
    columns: { sequence: true },
    orderBy: { sequence: "desc" },
  });
  return (last?.sequence ?? 0) + 1;
}

export async function insertPeriods(
  db: DbClient,
  rows: (PeriodValues & { tenantId: string; academicYearId: string; sequence: number })[],
) {
  if (rows.length === 0) return [];
  return db.insert(academicPeriods).values(rows).returning();
}

export async function updatePeriod(
  db: DbClient,
  tenantId: string,
  academicYearId: string,
  id: string,
  values: PeriodValues & { sequence?: number },
) {
  const [period] = await db
    .update(academicPeriods)
    .set(values)
    .where(
      and(
        eq(academicPeriods.tenantId, tenantId),
        eq(academicPeriods.academicYearId, academicYearId),
        eq(academicPeriods.id, id),
      ),
    )
    .returning({ id: academicPeriods.id });
  return period ?? null;
}

/** Moves the numbers of a year's periods out of the way, so they can be given again in one transaction. */
export async function setAsidePeriodSequences(db: DbClient, tenantId: string, academicYearId: string) {
  await db
    .update(academicPeriods)
    .set({ sequence: sql`${academicPeriods.sequence} + 1000` })
    .where(and(eq(academicPeriods.tenantId, tenantId), eq(academicPeriods.academicYearId, academicYearId)));
}

/** Moves a period from one status to another; returns null when it was not in `from` any more. */
export async function changePeriodStatus(
  db: DbClient,
  tenantId: string,
  academicYearId: string,
  id: string,
  from: PeriodStatus,
  to: PeriodStatus,
) {
  const [period] = await db
    .update(academicPeriods)
    .set({ status: to })
    .where(
      and(
        eq(academicPeriods.tenantId, tenantId),
        eq(academicPeriods.academicYearId, academicYearId),
        eq(academicPeriods.id, id),
        eq(academicPeriods.status, from),
      ),
    )
    .returning({ id: academicPeriods.id });
  return period ?? null;
}

/** Closes every other active period of the year. */
export async function closeOtherActivePeriods(
  db: DbClient,
  tenantId: string,
  academicYearId: string,
  exceptId: string,
) {
  return db
    .update(academicPeriods)
    .set({ status: "closed" })
    .where(
      and(
        eq(academicPeriods.tenantId, tenantId),
        eq(academicPeriods.academicYearId, academicYearId),
        eq(academicPeriods.status, "active"),
        ne(academicPeriods.id, exceptId),
      ),
    )
    .returning({ id: academicPeriods.id });
}

/** What a period already holds. Lessons and registers count too: deleting would lose or orphan them. */
export async function listPeriodUses(db: DbClient, tenantId: string, id: string): Promise<string[]> {
  const holders = [
    ["lessons", timetableEntries],
    ["registers", registers],
    ["assessments", assessments],
    ["results", resultPublications],
    ["remarks", reportRemarks],
    ["fees", feeStructures],
  ] as const;
  const uses: string[] = [];
  for (const [use, table] of holders) {
    const count = await db.$count(table, and(eq(table.tenantId, tenantId), eq(table.academicPeriodId, id)));
    if (count > 0) uses.push(use);
  }
  return uses;
}

export async function deletePlannedPeriod(db: DbClient, tenantId: string, academicYearId: string, id: string) {
  const [period] = await db
    .delete(academicPeriods)
    .where(
      and(
        eq(academicPeriods.tenantId, tenantId),
        eq(academicPeriods.academicYearId, academicYearId),
        eq(academicPeriods.id, id),
        eq(academicPeriods.status, "planned"),
      ),
    )
    .returning({ id: academicPeriods.id });
  return period ?? null;
}

/** Closes every active period of the given years (used when the years themselves are closed). */
export async function closeActivePeriodsOfYears(db: DbClient, tenantId: string, academicYearIds: string[]) {
  if (academicYearIds.length === 0) return [];
  return db
    .update(academicPeriods)
    .set({ status: "closed" })
    .where(
      and(
        eq(academicPeriods.tenantId, tenantId),
        inArray(academicPeriods.academicYearId, academicYearIds),
        eq(academicPeriods.status, "active"),
      ),
    )
    .returning({ id: academicPeriods.id });
}
