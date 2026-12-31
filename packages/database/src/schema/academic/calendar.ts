import { sql } from "drizzle-orm";
import { check, index, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";

/**
 * Academic configuration owned by academic-service. `institution_id` and `campus_id` refer to
 * tenant-service rows by value only: no cross-service foreign keys.
 */
export const academicSchema = snakeCase.schema("academic");

export const periodStatusEnum = academicSchema.enum("period_status", ["planned", "active", "closed"]);

export const periodKindEnum = academicSchema.enum("period_kind", [
  "term",
  "semester",
  "trimester",
  "quarter",
  "block",
  "intake",
  "session",
]);

export const academicYears = academicSchema.table(
  "academic_years",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    /** Display name such as `2026/27`. */
    name: t.text().notNull(),
    startsOn: t.date().notNull(),
    endsOn: t.date().notNull(),
    status: periodStatusEnum().notNull().default("planned"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("academic_years_institution_name_unique").on(
      table.tenantId,
      table.institutionId,
      table.name,
    ),
    // Only one current academic year per institution.
    uniqueIndex("academic_years_one_active")
      .on(table.tenantId, table.institutionId)
      .where(sql`${table.status} = 'active'`),
    check("academic_years_dates_check", sql`${table.endsOn} > ${table.startsOn}`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** A term, semester, trimester, block, intake or session inside an academic year. */
export const academicPeriods = academicSchema.table(
  "academic_periods",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    academicYearId: t
      .uuid()
      .notNull()
      .references(() => academicYears.id, { onDelete: "cascade" }),
    kind: periodKindEnum().notNull(),
    name: t.text().notNull(),
    sequence: t.smallint().notNull(),
    startsOn: t.date().notNull(),
    endsOn: t.date().notNull(),
    status: periodStatusEnum().notNull().default("planned"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("academic_periods_year_sequence_unique").on(
      table.tenantId,
      table.academicYearId,
      table.sequence,
    ),
    index("academic_periods_year_idx").on(table.academicYearId),
    check("academic_periods_dates_check", sql`${table.endsOn} >= ${table.startsOn}`),
    check("academic_periods_sequence_check", sql`${table.sequence} > 0`),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type AcademicYear = typeof academicYears.$inferSelect;
export type AcademicPeriod = typeof academicPeriods.$inferSelect;
