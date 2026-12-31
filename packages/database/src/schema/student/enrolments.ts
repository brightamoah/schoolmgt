import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicYears } from "../academic/calendar";
import { classGroups, educationLevels, programmes } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "./learners";
import { enrolmentStatusEnum, studentSchema } from "./schema";

/**
 * A learner's place in a class for one academic year. Moves and promotions close the row and open
 * a new one, so the rows are the learner's enrolment history.
 */
export const enrolments = studentSchema.table(
  "enrolments",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    learnerId: t
      .uuid()
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    academicYearId: t
      .uuid()
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    classGroupId: t
      .uuid()
      .notNull()
      .references(() => classGroups.id, { onDelete: "restrict" }),
    /** Copied from the class when enrolling, for reports that group by level. */
    educationLevelId: t.uuid().references(() => educationLevels.id, { onDelete: "set null" }),
    /** SHS elective programme or college course of study. */
    programmeId: t.uuid().references(() => programmes.id, { onDelete: "set null" }),
    status: enrolmentStatusEnum().notNull().default("active"),
    enrolledOn: t.date().notNull(),
    leftOn: t.date(),
    reason: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    // One active enrolment per learner per academic year.
    uniqueIndex("student_enrolments_one_active")
      .on(table.tenantId, table.learnerId, table.academicYearId)
      .where(sql`${table.status} = 'active'`),
    index("student_enrolments_class_idx").on(table.tenantId, table.classGroupId, table.status),
    index("student_enrolments_learner_idx").on(table.tenantId, table.learnerId),
    index("student_enrolments_year_level_idx").on(table.tenantId, table.academicYearId, table.educationLevelId),
    check("student_enrolments_dates_check", sql`${table.leftOn} is null or ${table.leftOn} >= ${table.enrolledOn}`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type Enrolment = typeof enrolments.$inferSelect;
