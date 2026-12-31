import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { educationStageEnum } from "../tenant/institutions";
import { academicSchema, academicYears } from "./calendar";

export const catalogStatusEnum = academicSchema.enum("catalog_status", ["draft", "active", "archived"]);

export const classStatusEnum = academicSchema.enum("class_status", ["active", "archived"]);

export const classTeacherRoleEnum = academicSchema.enum("class_teacher_role", [
  "lead",
  "co_teacher",
  "assistant",
]);

/** Whether one teacher takes a class for every subject, or each subject has its own teacher. */
export const teachingModeEnum = academicSchema.enum("teaching_mode", ["class_teacher", "subject_teachers"]);

/** An ordered stage of study: Nursery 1, Grade 4, Year 9, Level 3, Year 2 of a degree. */
export const educationLevels = academicSchema.table(
  "education_levels",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    code: t.text().notNull(),
    name: t.text().notNull(),
    sequence: t.smallint().notNull(),
    /** Typical age range in years, for guidance and early-years ratios. */
    ageFrom: t.smallint(),
    ageTo: t.smallint(),
    /** Which stage the level belongs to (Primary, JHS…); groups levels on screen and in reports. */
    stage: educationStageEnum(),
    /** Null means the usual way for the stage (`usualTeachingMode` in contracts). */
    teachingMode: teachingModeEnum(),
    /** National or board exam at the end of the level, for example `BECE` or `WASSCE`. */
    externalExam: t.text(),
    isActive: t.boolean().notNull().default(true),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("academic_levels_institution_code_unique").on(
      table.tenantId,
      table.institutionId,
      table.code,
    ),
    index("academic_levels_institution_sequence_idx").on(table.institutionId, table.sequence),
    check(
      "academic_levels_age_check",
      sql`${table.ageFrom} is null or ${table.ageTo} is null or ${table.ageTo} >= ${table.ageFrom}`,
    ),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** A course of study: a degree, diploma, track or stream such as General Science. */
export const programmes = academicSchema.table(
  "programmes",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    code: t.text().notNull(),
    name: t.text().notNull(),
    description: t.text(),
    /** Award on completion, for example `BSc` or `Certificate II`. */
    award: t.text(),
    /** Planned length in academic periods. */
    durationPeriods: t.smallint(),
    creditsRequired: t.numeric({ precision: 7, scale: 2 }),
    status: catalogStatusEnum().notNull().default("active"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("academic_programmes_institution_code_unique").on(
      table.tenantId,
      table.institutionId,
      table.code,
    ),
    check(
      "academic_programmes_duration_check",
      sql`${table.durationPeriods} is null or ${table.durationPeriods} > 0`,
    ),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** A subject (school) or course/module (college) that can be taught and assessed. */
export const courses = academicSchema.table(
  "courses",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    code: t.text().notNull(),
    name: t.text().notNull(),
    description: t.text(),
    department: t.text(),
    credits: t.numeric({ precision: 6, scale: 2 }),
    status: catalogStatusEnum().notNull().default("active"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("academic_courses_institution_code_unique").on(
      table.tenantId,
      table.institutionId,
      table.code,
    ),
    check("academic_courses_credits_check", sql`${table.credits} is null or ${table.credits} >= 0`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/**
 * A group of learners for one academic year: a homeroom (Grade 4 Gold), a cohort or a stream.
 * Course sections and timetables build on this in the scheduling module.
 */
export const classGroups = academicSchema.table(
  "class_groups",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    academicYearId: t
      .uuid()
      .notNull()
      .references(() => academicYears.id, { onDelete: "restrict" }),
    levelId: t.uuid().references(() => educationLevels.id, { onDelete: "set null" }),
    programmeId: t.uuid().references(() => programmes.id, { onDelete: "set null" }),
    /** tenant.campuses id (by value). */
    campusId: t.uuid(),
    code: t.text().notNull(),
    name: t.text().notNull(),
    capacity: t.smallint(),
    room: t.text(),
    status: classStatusEnum().notNull().default("active"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("academic_class_groups_year_code_unique").on(
      table.tenantId,
      table.academicYearId,
      table.code,
    ),
    index("academic_class_groups_institution_idx").on(table.institutionId, table.academicYearId),
    check(
      "academic_class_groups_capacity_check",
      sql`${table.capacity} is null or ${table.capacity} > 0`,
    ),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Staff assigned to a class group. `user_id` is an identity user (by value). */
export const classTeachers = academicSchema.table(
  "class_teachers",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    classGroupId: t
      .uuid()
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    userId: t.uuid().notNull(),
    role: classTeacherRoleEnum().notNull().default("lead"),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("academic_class_teachers_unique").on(table.tenantId, table.classGroupId, table.userId),
    index("academic_class_teachers_user_idx").on(table.tenantId, table.userId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/**
 * Staff who teach one subject to a class. They enter that subject's marks only; registers, remarks
 * and class results stay with the class teachers.
 */
export const subjectTeachers = academicSchema.table(
  "subject_teachers",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    classGroupId: t
      .uuid()
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    courseId: t
      .uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    userId: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("academic_subject_teachers_unique").on(
      table.tenantId,
      table.classGroupId,
      table.courseId,
      table.userId,
    ),
    index("academic_subject_teachers_user_idx").on(table.tenantId, table.userId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type EducationLevel = typeof educationLevels.$inferSelect;
export type Programme = typeof programmes.$inferSelect;
export type Course = typeof courses.$inferSelect;
export type ClassGroup = typeof classGroups.$inferSelect;
export type ClassTeacher = typeof classTeachers.$inferSelect;
