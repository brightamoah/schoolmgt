import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicPeriods } from "../academic/calendar";
import { classGroups, courses, educationLevels } from "../academic/structure";
import { learnerScopePolicy, schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import { assessmentSchema, assessmentStatusEnum, componentKindEnum, markFlagEnum } from "./schema";

/**
 * A bucket of the term score with its weight: "Class score 30%" and "Exam 70%". Rows without a
 * level are the school's structure; a level with its own rows uses those instead. Weights of one
 * scope add up to 100 (checked by the service, which replaces a scope's rows together).
 */
export const assessmentComponents = assessmentSchema.table(
  "components",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    levelId: t.uuid().references(() => educationLevels.id, { onDelete: "cascade" }),
    name: t.text().notNull(),
    kind: componentKindEnum().notNull(),
    weight: t.smallint().notNull(),
    sequence: t.smallint().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    index("assessment_components_scope_idx").on(table.tenantId, table.institutionId, table.levelId),
    check("assessment_components_weight_check", sql`${table.weight} between 1 and 100`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** One piece of assessed work for a class and subject in a term: a test, an exercise, the exam. */
export const assessments = assessmentSchema.table(
  "assessments",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    classGroupId: t
      .uuid()
      .notNull()
      .references(() => classGroups.id, { onDelete: "restrict" }),
    courseId: t
      .uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    academicPeriodId: t
      .uuid()
      .notNull()
      .references(() => academicPeriods.id, { onDelete: "restrict" }),
    componentId: t
      .uuid()
      .notNull()
      .references(() => assessmentComponents.id, { onDelete: "restrict" }),
    title: t.text().notNull(),
    maxScore: t.numeric({ precision: 6, scale: 2, mode: "number" }).notNull(),
    heldOn: t.date(),
    status: assessmentStatusEnum().notNull().default("draft"),
    /** Bumped on every save of the mark sheet; the client sends the version it loaded. */
    version: t.integer().notNull().default(1),
    createdBy: t.uuid().notNull(),
    publishedBy: t.uuid(),
    publishedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    index("assessment_assessments_class_idx").on(table.tenantId, table.classGroupId, table.academicPeriodId),
    index("assessment_assessments_course_idx").on(table.tenantId, table.courseId, table.academicPeriodId),
    check("assessment_assessments_max_check", sql`${table.maxScore} > 0 and ${table.maxScore} <= 1000`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** One learner's result in one assessment: a score, or a flag when there is no score. */
export const assessmentMarks = assessmentSchema.table(
  "marks",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    assessmentId: t
      .uuid()
      .notNull()
      .references(() => assessments.id, { onDelete: "cascade" }),
    learnerId: t
      .uuid()
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    score: t.numeric({ precision: 6, scale: 2, mode: "number" }),
    flag: markFlagEnum(),
    comment: t.text(),
    recordedBy: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("assessment_marks_unique").on(table.tenantId, table.assessmentId, table.learnerId),
    index("assessment_marks_learner_idx").on(table.tenantId, table.learnerId),
    check(
      "assessment_marks_score_or_flag_check",
      sql`(${table.score} is null) <> (${table.flag} is null) and (${table.score} is null or ${table.score} >= 0)`,
    ),
    tenantIsolationPolicy(table.tenantId),
    learnerScopePolicy(table.learnerId),
  ],
);

/**
 * Additive history: every change to a mark of a published assessment keeps the old and new value,
 * who changed it and why. Rows are never updated or deleted by the application.
 */
export const assessmentMarkCorrections = assessmentSchema.table(
  "mark_corrections",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    markId: t
      .uuid()
      .notNull()
      .references(() => assessmentMarks.id, { onDelete: "cascade" }),
    fromScore: t.numeric({ precision: 6, scale: 2, mode: "number" }),
    fromFlag: markFlagEnum(),
    toScore: t.numeric({ precision: 6, scale: 2, mode: "number" }),
    toFlag: markFlagEnum(),
    reason: t.text().notNull(),
    correctedBy: t.uuid().notNull(),
    correctedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("assessment_mark_corrections_mark_idx").on(table.tenantId, table.markId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type AssessmentComponent = typeof assessmentComponents.$inferSelect;
export type Assessment = typeof assessments.$inferSelect;
export type AssessmentMark = typeof assessmentMarks.$inferSelect;
export type AssessmentMarkCorrection = typeof assessmentMarkCorrections.$inferSelect;
