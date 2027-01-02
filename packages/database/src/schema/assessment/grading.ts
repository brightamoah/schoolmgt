import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { educationLevels } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { assessmentSchema, gradingPresetEnum, gradingSchemeStatusEnum } from "./schema";

/**
 * A school's grading scheme (WASSCE A1–F9, BECE 1–9, standards-based HP–E, letters, GPA…).
 * Once results are published with a scheme it is never changed in place: an edit retires it and
 * creates the next `version`, so old report cards keep the grades they were issued with.
 */
export const gradingSchemes = assessmentSchema.table(
  "grading_schemes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    name: t.text().notNull(),
    preset: gradingPresetEnum().notNull().default("custom"),
    status: gradingSchemeStatusEnum().notNull().default("active"),
    version: t.integer().notNull().default(1),
    /** The scheme this one replaced, when it is an edited copy. */
    previousId: t.uuid(),
    createdBy: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    index("assessment_grading_schemes_institution_idx").on(table.tenantId, table.institutionId, table.status),
    check("assessment_grading_schemes_version_check", sql`${table.version} > 0`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** One grade of a scheme: a score range (percent) with its label, grade point, remark and pass flag. */
export const gradeBands = assessmentSchema.table(
  "grade_bands",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    schemeId: t
      .uuid()
      .notNull()
      .references(() => gradingSchemes.id, { onDelete: "cascade" }),
    sequence: t.smallint().notNull(),
    minScore: t.numeric({ precision: 5, scale: 2, mode: "number" }).notNull(),
    maxScore: t.numeric({ precision: 5, scale: 2, mode: "number" }).notNull(),
    grade: t.text().notNull(),
    gradePoint: t.numeric({ precision: 4, scale: 2, mode: "number" }),
    remark: t.text(),
    isPass: t.boolean().notNull().default(true),
  }),
  table => [
    uniqueIndex("assessment_grade_bands_sequence_unique").on(table.tenantId, table.schemeId, table.sequence),
    check(
      "assessment_grade_bands_range_check",
      sql`${table.minScore} >= 0 and ${table.maxScore} <= 100 and ${table.maxScore} >= ${table.minScore}`,
    ),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/** Assessment rules of one institution. A missing row means the defaults (no scheme, no positions). */
export const assessmentSettings = assessmentSchema.table(
  "settings",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    /** The school-wide scheme; a level link overrides it. */
    defaultSchemeId: t.uuid().references(() => gradingSchemes.id, { onDelete: "set null" }),
    /** Show positions in subject and class. Off by default: GES discourages ranking. */
    showPositions: t.boolean().notNull().default(false),
    /** School report card template, header/table style, colours and ordered sections (`reportCardDesignSchema`). */
    reportDesign: t.jsonb().$type<Record<string, unknown>>(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("assessment_settings_institution_unique").on(table.tenantId, table.institutionId),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** A level that grades with its own scheme instead of the school default (KG standards-based, JHS BECE…). */
export const levelGradingSchemes = assessmentSchema.table(
  "level_schemes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    levelId: t
      .uuid()
      .notNull()
      .references(() => educationLevels.id, { onDelete: "cascade" }),
    schemeId: t
      .uuid()
      .notNull()
      .references(() => gradingSchemes.id, { onDelete: "cascade" }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("assessment_level_schemes_level_unique").on(table.tenantId, table.levelId),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type GradingScheme = typeof gradingSchemes.$inferSelect;
export type GradeBand = typeof gradeBands.$inferSelect;
export type AssessmentSettingsRow = typeof assessmentSettings.$inferSelect;
export type LevelGradingScheme = typeof levelGradingSchemes.$inferSelect;
