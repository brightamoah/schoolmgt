import type { PeriodStatus } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import type { YearRowWithPeriods } from "../../utils/mappers";
import { academicYears, classGroups, feeStructures, intakes, invoices } from "@athena/database";
import { and, eq } from "drizzle-orm";

type YearValues = {
  name: string;
  startsOn: string;
  endsOn: string;
};

function yearQueryConfig(db: DbClient) {
  return {
    with: {
      periods: {
        orderBy: { startsOn: "asc" as const, sequence: "asc" as const },
      },
    },
    extras: {
      classCount: (table: typeof academicYears) =>
        db.$count(classGroups, eq(classGroups.academicYearId, table.id)),
    },
  };
}

/** Every year of an institution with its periods, newest first. */
export async function listYears(
  db: DbClient,
  tenantId: string,
  institutionId: string,
): Promise<YearRowWithPeriods[]> {
  return db.query.academicYears.findMany({
    where: { tenantId, institutionId },
    orderBy: { startsOn: "desc" },
    ...yearQueryConfig(db),
  });
}

export async function findYear(
  db: DbClient,
  tenantId: string,
  id: string,
): Promise<YearRowWithPeriods | null> {
  const year = await db.query.academicYears.findFirst({
    where: { tenantId, id },
    ...yearQueryConfig(db),
  });
  return year ?? null;
}

/**
 * Reads a year and locks its row until the transaction ends, so concurrent period and status
 * changes of the same year are serialised. `SELECT … FOR UPDATE` is not expressible with the
 * relational API.
 */
export async function lockYear(db: DbClient, tenantId: string, id: string) {
  const [year] = await db
    .select()
    .from(academicYears)
    .where(and(eq(academicYears.tenantId, tenantId), eq(academicYears.id, id)))
    .for("update");
  return year ?? null;
}

export async function findActiveYear(
  db: DbClient,
  tenantId: string,
  institutionId: string,
  today: string = new Date().toISOString().slice(0, 10),
) {
  const year = await db.query.academicYears.findFirst({
    where: { tenantId, institutionId, status: "active" },
    columns: { id: true, name: true, endsOn: true },
    with: {
      periods: {
        where: {
          OR: [
            { status: "active" },
            {
              startsOn: { lte: today },
              endsOn: { gte: today },
            },
          ],
        },
        columns: { name: true, status: true },
        orderBy: { sequence: "asc" },
      },
    },
  });
  if (!year) return null;

  // A term someone marked active wins; otherwise the one today falls in.
  const current = year.periods.find(period => period.status === "active") ?? year.periods[0];
  return {
    id: year.id,
    name: year.name,
    endsOn: year.endsOn,
    periods: current
      ? [current]
      : [],
  };
}

export async function insertYear(
  db: DbClient,
  values: YearValues & { tenantId: string; institutionId: string },
) {
  const [year] = await db.insert(academicYears).values(values).returning();
  if (!year) throw new Error("Academic year insert returned no row.");
  return year;
}

export async function updateYear(db: DbClient, tenantId: string, id: string, values: YearValues) {
  const [year] = await db
    .update(academicYears)
    .set(values)
    .where(and(eq(academicYears.tenantId, tenantId), eq(academicYears.id, id)))
    .returning({ id: academicYears.id });
  return year ?? null;
}

/** Moves a year from one status to another; returns null when it was not in `from` any more. */
export async function changeYearStatus(
  db: DbClient,
  tenantId: string,
  id: string,
  from: PeriodStatus,
  to: PeriodStatus,
) {
  const [year] = await db
    .update(academicYears)
    .set({ status: to })
    .where(
      and(eq(academicYears.tenantId, tenantId), eq(academicYears.id, id), eq(academicYears.status, from)),
    )
    .returning({ id: academicYears.id });
  return year ?? null;
}

/** Closes the institution's current active year, if any. */
export async function closeActiveYear(db: DbClient, tenantId: string, institutionId: string) {
  return db
    .update(academicYears)
    .set({ status: "closed" })
    .where(
      and(
        eq(academicYears.tenantId, tenantId),
        eq(academicYears.institutionId, institutionId),
        eq(academicYears.status, "active"),
      ),
    )
    .returning({ id: academicYears.id });
}

export async function deletePlannedYear(db: DbClient, tenantId: string, id: string) {
  const [year] = await db
    .delete(academicYears)
    .where(
      and(eq(academicYears.tenantId, tenantId), eq(academicYears.id, id), eq(academicYears.status, "planned")),
    )
    .returning({ id: academicYears.id });
  return year ?? null;
}

export async function countYears(db: DbClient, tenantId: string, institutionId: string) {
  return db.$count(
    academicYears,
    and(eq(academicYears.tenantId, tenantId), eq(academicYears.institutionId, institutionId)),
  );
}

/** What a year already holds. Enrolments, registers and marks all need a class, so classes cover them. */
export async function listYearUses(db: DbClient, tenantId: string, id: string): Promise<string[]> {
  const holders = [
    ["classes", classGroups],
    ["intakes", intakes],
    ["fees", feeStructures],
    ["invoices", invoices],
  ] as const;
  const uses: string[] = [];
  for (const [use, table] of holders) {
    const count = await db.$count(table, and(eq(table.tenantId, tenantId), eq(table.academicYearId, id)));
    if (count > 0) uses.push(use);
  }
  return uses;
}

/** The year's own columns, without periods or counts. */
export async function findYearHeader(db: DbClient, tenantId: string, id: string) {
  const year = await db.query.academicYears.findFirst({
    where: { tenantId, id },
    columns: {
      id: true,
      institutionId: true,
      status: true,
      startsOn: true,
      endsOn: true,
    },
  });
  return year ?? null;
}
