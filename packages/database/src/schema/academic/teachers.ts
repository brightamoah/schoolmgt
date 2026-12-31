import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { academicSchema } from "./calendar";
import { courses } from "./structure";

/** Staff who teach at a school. Only they are offered for classes, subjects and lessons. */
export const teachers = academicSchema.table(
  "teachers",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    /** identity.users id (by value). */
    userId: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("academic_teachers_unique").on(table.tenantId, table.institutionId, table.userId),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** The subjects a teacher can teach. What they teach to which class is in `subject_teachers`. */
export const teacherSubjects = academicSchema.table(
  "teacher_subjects",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    teacherId: t
      .uuid()
      .notNull()
      .references(() => teachers.id, { onDelete: "cascade" }),
    courseId: t
      .uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("academic_teacher_subjects_unique").on(table.tenantId, table.teacherId, table.courseId),
    index("academic_teacher_subjects_course_idx").on(table.courseId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type Teacher = typeof teachers.$inferSelect;
