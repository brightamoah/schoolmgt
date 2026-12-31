import { sql } from "drizzle-orm";
import { check, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { attendanceSchema, registersPerDayEnum } from "./schema";

/** Register rules for one institution. A missing row means the defaults below. */
export const attendanceSettings = attendanceSchema.table(
  "settings",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    registersPerDay: registersPerDayEnum().notNull().default("once"),
    /** How many days back a teacher may take or change a register (0 = today only). */
    editWindowDays: t.integer().notNull().default(3),
    /** Count Saturday and Sunday as school days (weekend classes, boarding schools). */
    weekendRegisters: t.boolean().notNull().default(false),
    /** Learners at or below this attendance rate (percent) are flagged in reports. */
    lowAttendancePercent: t.integer().notNull().default(90),
    /** Email the main guardian when a submitted register marks their child absent without a reason. */
    notifyAbsences: t.boolean().notNull().default(false),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("attendance_settings_institution_unique").on(table.tenantId, table.institutionId),
    check("attendance_settings_window_check", sql`${table.editWindowDays} between 0 and 60`),
    check("attendance_settings_low_check", sql`${table.lowAttendancePercent} between 0 and 100`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type AttendanceSettings = typeof attendanceSettings.$inferSelect;
