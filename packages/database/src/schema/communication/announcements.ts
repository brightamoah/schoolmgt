import { sql } from "drizzle-orm";
import { check, index } from "drizzle-orm/pg-core";
import { classGroups, educationLevels } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { announcementAudienceEnum, communicationSchema } from "./schema";

/** A message to the school, one level or one class. */
export const announcements = communicationSchema.table(
  "announcements",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    audience: announcementAudienceEnum().notNull(),
    /** At most one of the two; both null means the whole school. */
    levelId: t.uuid().references(() => educationLevels.id, { onDelete: "cascade" }),
    classGroupId: t.uuid().references(() => classGroups.id, { onDelete: "cascade" }),
    title: t.text().notNull(),
    body: t.text().notNull(),
    pinned: t.boolean().notNull().default(false),
    /** The last day it is shown; null keeps it. */
    expiresOn: t.date({ mode: "string" }),
    /** When guardians were emailed, so it happens once. */
    emailedAt: t.timestamp({ withTimezone: true }),
    /** `identity.users.id`, by value. */
    createdByUserId: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    index("communication_announcements_list_idx").on(table.tenantId, table.institutionId, table.createdAt),
    check("communication_announcements_target_check", sql`${table.levelId} is null or ${table.classGroupId} is null`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type AnnouncementRow = typeof announcements.$inferSelect;
