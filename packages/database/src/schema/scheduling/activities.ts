import { sql } from "drizzle-orm";
import { check, index } from "drizzle-orm/pg-core";
import { classGroups } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { activityAudienceEnum, activityCategoryEnum, schedulingSchema } from "./schema";

/** Something on the school calendar. Weekly repeats are one row, expanded when read. */
export const activities = schedulingSchema.table(
  "activities",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    title: t.text().notNull(),
    description: t.text(),
    category: activityCategoryEnum().notNull().default("other"),
    audience: activityAudienceEnum().notNull().default("everyone"),
    startsOn: t.date({ mode: "string" }).notNull(),
    endsOn: t.date({ mode: "string" }).notNull(),
    /** Both null for an all-day activity. */
    startsAt: t.time(),
    endsAt: t.time(),
    location: t.text(),
    /** Null means the whole school. */
    classGroupId: t.uuid().references(() => classGroups.id, { onDelete: "cascade" }),
    /** Repeats every week until this day (included); null happens once. */
    repeatUntil: t.date({ mode: "string" }),
    /** `identity.users.id`, by value. Null for a public holiday the system added. */
    createdByUserId: t.uuid(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    index("scheduling_activities_dates_idx").on(table.tenantId, table.institutionId, table.startsOn),
    check("scheduling_activities_dates_check", sql`${table.endsOn} >= ${table.startsOn}`),
    check("scheduling_activities_times_check", sql`(${table.startsAt} is null) = (${table.endsAt} is null)`),
    check("scheduling_activities_repeat_check", sql`${table.repeatUntil} is null or ${table.repeatUntil} > ${table.endsOn}`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type ActivityRow = typeof activities.$inferSelect;
