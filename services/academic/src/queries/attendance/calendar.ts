import type { DbClient } from "@athena/database";

/**
 * The academic year of an institution that contains `date`, with the term (or semester) that
 * contains it. When years overlap, the active year wins, then a closed one, then a planned one.
 */
export async function findYearForDate(db: DbClient, tenantId: string, institutionId: string, date: string) {
  const years = await db.query.academicYears.findMany({
    where: {
      tenantId,
      institutionId,
      startsOn: { lte: date },
      endsOn: { gte: date },
    },
    columns: {
      id: true,
      name: true,
      status: true,
      startsOn: true,
      endsOn: true,
    },
    with: {
      periods: {
        where: {
          startsOn: { lte: date },
          endsOn: { gte: date },
        },
        columns: {
          id: true,
          name: true,
          startsOn: true,
          endsOn: true,
        },
      },
    },
  });

  const rank = { active: 0, closed: 1, planned: 2 } as const;
  const [year] = years.sort((a, b) => rank[a.status] - rank[b.status]);
  return year ?? null;
}

/** One year with the period that contains `date` (if any). */
export async function findYearWithPeriodOn(db: DbClient, tenantId: string, academicYearId: string, date: string) {
  const year = await db.query.academicYears.findFirst({
    where: { tenantId, id: academicYearId },
    columns: {
      id: true,
      name: true,
      status: true,
      startsOn: true,
      endsOn: true,
    },
    with: {
      periods: {
        where: {
          startsOn: { lte: date },
          endsOn: { gte: date },
        },
        columns: {
          id: true,
          name: true,
          startsOn: true,
          endsOn: true,
        },
      },
    },
  });
  return year ?? null;
}

/** The terms of a year. */
export async function listYearPeriods(db: DbClient, tenantId: string, academicYearId: string) {
  return db.query.academicPeriods.findMany({
    where: { tenantId, academicYearId },
    columns: {
      id: true,
      name: true,
      startsOn: true,
      endsOn: true,
    },
  });
}

/** Whether the year is divided into terms at all. */
export async function yearHasPeriods(db: DbClient, tenantId: string, academicYearId: string): Promise<boolean> {
  const period = await db.query.academicPeriods.findFirst({
    where: { tenantId, academicYearId },
    columns: { id: true },
  });
  return period !== undefined;
}

export type YearForDate = NonNullable<Awaited<ReturnType<typeof findYearForDate>>>;
