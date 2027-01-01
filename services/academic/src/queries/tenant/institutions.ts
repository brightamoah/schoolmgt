import type { DbClient } from "@athena/database";

/** What decides which public holidays a school has, and in which language they are written. */
export async function findHolidaySchool(db: DbClient, tenantId: string, institutionId: string) {
  const row = await db.query.institutions.findFirst({
    where: { tenantId, id: institutionId },
    columns: { countryCode: true, timezone: true, locale: true },
  });
  return row ?? null;
}
