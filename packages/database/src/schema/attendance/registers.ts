import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicPeriods, academicYears } from "../academic/calendar";
import { classGroups } from "../academic/structure";
import { learnerScopePolicy, schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import {
  absenceReasonEnum,
  attendanceSchema,
  attendanceStatusEnum,
  registerSessionEnum,
  registerStatusEnum,
} from "./schema";

/** One class register: a class, a school day and, for twice-daily schools, morning or afternoon. */
export const registers = attendanceSchema.table(
  "registers",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    classGroupId: t
      .uuid()
      .notNull()
      .references(() => classGroups.id, { onDelete: "restrict" }),
    academicYearId: t
      .uuid()
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    /** The term or semester the date falls in, when the year has one. */
    academicPeriodId: t.uuid().references(() => academicPeriods.id, { onDelete: "set null" }),
    date: t.date().notNull(),
    session: registerSessionEnum().notNull().default("daily"),
    status: registerStatusEnum().notNull().default("draft"),
    /** Bumped on every save; the client sends the version it loaded so concurrent edits are caught. */
    version: t.integer().notNull().default(1),
    takenBy: t.uuid().notNull(),
    submittedBy: t.uuid(),
    submittedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("attendance_registers_unique").on(table.tenantId, table.classGroupId, table.date, table.session),
    index("attendance_registers_day_idx").on(table.tenantId, table.institutionId, table.date),
    index("attendance_registers_class_idx").on(table.tenantId, table.classGroupId, table.date),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** One learner's mark in one register. */
export const attendanceRecords = attendanceSchema.table(
  "records",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    registerId: t
      .uuid()
      .notNull()
      .references(() => registers.id, { onDelete: "cascade" }),
    learnerId: t
      .uuid()
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    status: attendanceStatusEnum().notNull(),
    reason: absenceReasonEnum(),
    minutesLate: t.integer(),
    note: t.text(),
    recordedBy: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("attendance_records_unique").on(table.tenantId, table.registerId, table.learnerId),
    index("attendance_records_learner_idx").on(table.tenantId, table.learnerId),
    check("attendance_records_minutes_check", sql`${table.minutesLate} is null or ${table.minutesLate} between 0 and 600`),
    tenantIsolationPolicy(table.tenantId),
    learnerScopePolicy(table.learnerId),
  ],
);

/**
 * Additive history: every change to a mark after the register was submitted keeps the old and new
 * value, who changed it and why. Rows are never updated or deleted by the application.
 */
export const attendanceCorrections = attendanceSchema.table(
  "corrections",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    recordId: t
      .uuid()
      .notNull()
      .references(() => attendanceRecords.id, { onDelete: "cascade" }),
    fromStatus: attendanceStatusEnum().notNull(),
    toStatus: attendanceStatusEnum().notNull(),
    reason: t.text().notNull(),
    correctedBy: t.uuid().notNull(),
    correctedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("attendance_corrections_record_idx").on(table.tenantId, table.recordId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type Register = typeof registers.$inferSelect;
export type AttendanceRecord = typeof attendanceRecords.$inferSelect;
export type AttendanceCorrection = typeof attendanceCorrections.$inferSelect;
