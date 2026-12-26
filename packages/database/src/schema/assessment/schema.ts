import { snakeCase } from "drizzle-orm/pg-core";

/**
 * Grading schemes, assessment structure, marks, published term results and report-card remarks.
 * The service catalogue assigns these to a future assessment-service (data schema `assessment`);
 * until it exists academic-service serves them under `/internal/v1/assessment/**`, so the tables
 * already live in their own schema and can move without a rename. `institution_id` refers to
 * tenant-service rows by value only.
 */
export const assessmentSchema = snakeCase.schema("assessment");

/** The preset a grading scheme started from; `custom` when built from scratch. */
export const gradingPresetEnum = assessmentSchema.enum("grading_preset", [
  "ghana_wassce",
  "ghana_bece",
  "ghana_standards",
  "letter",
  "gpa_4",
  "custom",
]);

/**
 * `active` schemes can be chosen; `retired` schemes were replaced by an edited copy after results
 * had been published with them, and stay only so published results keep their grades.
 */
export const gradingSchemeStatusEnum = assessmentSchema.enum("grading_scheme_status", ["active", "retired"]);

/** What kind of work an assessment component collects. */
export const componentKindEnum = assessmentSchema.enum("component_kind", [
  "class_work",
  "homework",
  "project",
  "test",
  "mid_term",
  "exam",
  "practical",
  "other",
]);

/** `draft` assessments are being marked; `published` marks need a reason to change. */
export const assessmentStatusEnum = assessmentSchema.enum("assessment_status", ["draft", "published"]);

/** A mark without a score: away on the day, excused from the work, or work not finished. */
export const markFlagEnum = assessmentSchema.enum("mark_flag", ["absent", "exempt", "incomplete"]);

/** Term results of one class: `published` results appear on report cards. */
export const resultStatusEnum = assessmentSchema.enum("result_status", ["draft", "published"]);
