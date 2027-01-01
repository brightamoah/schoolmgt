import { sql } from "drizzle-orm";
import { uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { schedulingSchema } from "./schema";

/**
 * Calendar years whose public holidays were put on a school's calendar. They are added once, so a holiday
 * the school removed or moved does not come back.
 */
export const holidayYears = schedulingSchema.table(
  "holiday_years",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    year: t.smallint().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("scheduling_holiday_years_unique").on(table.tenantId, table.institutionId, table.year),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);
