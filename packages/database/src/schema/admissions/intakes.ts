import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicYears } from "../academic/calendar";
import { educationLevels } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { admissionsSchema, intakeStatusEnum } from "./schema";

/** A round of applications for one academic year, such as "2027 main intake". */
export const intakes = admissionsSchema.table(
  "intakes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    academicYearId: t.uuid().notNull().references(() => academicYears.id, { onDelete: "restrict" }),
    name: t.text().notNull(),
    status: intakeStatusEnum().notNull().default("draft"),
    opensOn: t.date().notNull(),
    closesOn: t.date().notNull(),
    /** Shown to families above the form. */
    instructions: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("admissions_intakes_name_unique").on(table.tenantId, table.institutionId, sql`lower(${table.name})`),
    index("admissions_intakes_status_idx").on(table.tenantId, table.status),
    check("admissions_intakes_dates_check", sql`${table.closesOn} >= ${table.opensOn}`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Levels families can apply for, each with an optional number of places. */
export const intakeLevels = admissionsSchema.table(
  "intake_levels",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    intakeId: t.uuid().notNull().references(() => intakes.id, { onDelete: "cascade" }),
    levelId: t.uuid().notNull().references(() => educationLevels.id, { onDelete: "restrict" }),
    /** Null means no limit. */
    seats: t.integer(),
  }),
  table => [
    uniqueIndex("admissions_intake_levels_unique").on(table.tenantId, table.intakeId, table.levelId),
    check("admissions_intake_levels_seats_check", sql`${table.seats} is null or ${table.seats} > 0`),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type Intake = typeof intakes.$inferSelect;
