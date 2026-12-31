import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicPeriods } from "../academic/calendar";
import { classGroups, courses } from "../academic/structure";
import { learnerScopePolicy, schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import { gradingSchemes } from "./grading";
import { assessmentSchema, resultStatusEnum } from "./schema";

/**
 * The term results of one class. Publishing freezes every learner's subject results into
 * `subject_results` (with the scheme used), so report cards no longer move when marks, weights or
 * bands change; reopening deletes the snapshot and makes marks editable again.
 */
export const resultPublications = assessmentSchema.table(
  "result_publications",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    classGroupId: t
      .uuid()
      .notNull()
      .references(() => classGroups.id, { onDelete: "restrict" }),
    academicPeriodId: t
      .uuid()
      .notNull()
      .references(() => academicPeriods.id, { onDelete: "restrict" }),
    status: resultStatusEnum().notNull().default("draft"),
    /** The scheme the snapshot was graded with; locks it against in-place edits. */
    schemeId: t.uuid().references(() => gradingSchemes.id, { onDelete: "restrict" }),
    showPositions: t.boolean().notNull().default(false),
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
    uniqueIndex("assessment_result_publications_unique").on(table.tenantId, table.classGroupId, table.academicPeriodId),
    index("assessment_result_publications_scheme_idx").on(table.tenantId, table.schemeId),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** One learner's frozen result in one subject, written when the class's results are published. */
export const subjectResults = assessmentSchema.table(
  "subject_results",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    publicationId: t
      .uuid()
      .notNull()
      .references(() => resultPublications.id, { onDelete: "cascade" }),
    learnerId: t
      .uuid()
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    courseId: t
      .uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    /** Component scores as computed at publication: `[{ component_id, name, kind, weight, percent, score }]`. */
    components: t.jsonb().notNull(),
    total: t.numeric({ precision: 5, scale: 2, mode: "number" }),
    complete: t.boolean().notNull(),
    grade: t.text(),
    gradePoint: t.numeric({ precision: 4, scale: 2, mode: "number" }),
    remark: t.text(),
    isPass: t.boolean(),
    position: t.integer(),
  }),
  table => [
    uniqueIndex("assessment_subject_results_unique").on(
      table.tenantId,
      table.publicationId,
      table.learnerId,
      table.courseId,
    ),
    index("assessment_subject_results_learner_idx").on(table.tenantId, table.learnerId),
    tenantIsolationPolicy(table.tenantId),
    learnerScopePolicy(table.learnerId),
  ],
);

/** What teachers write on a learner's report card for one term. */
export const reportRemarks = assessmentSchema.table(
  "report_remarks",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    learnerId: t
      .uuid()
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    academicPeriodId: t
      .uuid()
      .notNull()
      .references(() => academicPeriods.id, { onDelete: "restrict" }),
    conduct: t.text(),
    interest: t.text(),
    classTeacherRemark: t.text(),
    headTeacherRemark: t.text(),
    updatedBy: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("assessment_report_remarks_unique").on(table.tenantId, table.learnerId, table.academicPeriodId),
    tenantIsolationPolicy(table.tenantId),
    learnerScopePolicy(table.learnerId),
  ],
);

export type ResultPublication = typeof resultPublications.$inferSelect;
export type SubjectResultRow = typeof subjectResults.$inferSelect;
export type ReportRemark = typeof reportRemarks.$inferSelect;
