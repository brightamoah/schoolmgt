import type { DbClient } from "@athena/database";
import { holidayYears } from "@athena/database";

export async function listHolidayYears(db: DbClient, tenantId: string, institutionId: string, years: number[]) {
  const rows = await db.query.holidayYears.findMany({
    where: {
      tenantId,
      institutionId,
      year: { in: years },
    },
    columns: { year: true },
  });
  return rows.map(row => row.year);
}

/** Returns the years nobody claimed before. Two requests at once never both get the same year. */
export async function claimHolidayYears(db: DbClient, tenantId: string, institutionId: string, years: number[]) {
  const rows = await db
    .insert(holidayYears)
    .values(years.map(year => ({ tenantId, institutionId, year })))
    .onConflictDoNothing()
    .returning({ year: holidayYears.year });
  return rows.map(row => row.year);
}
