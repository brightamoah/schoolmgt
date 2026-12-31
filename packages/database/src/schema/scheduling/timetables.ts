import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicPeriods } from "../academic/calendar";
import { classGroups, courses } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { schedulingSchema, slotKindEnum } from "./schema";

/** The weekdays a school teaches on (ISO: 1 = Monday). A missing row means Monday to Friday. */
export const scheduleSettings = schedulingSchema.table(
  "schedule_settings",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    weekdays: t.smallint().array().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("scheduling_settings_institution_unique").on(table.tenantId, table.institutionId),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** The parts of a school day: lessons, breaks and assembly. Overlaps are refused when saving. */
export const timeSlots = schedulingSchema.table(
  "time_slots",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    name: t.text().notNull(),
    kind: slotKindEnum().notNull().default("lesson"),
    startsAt: t.time().notNull(),
    endsAt: t.time().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    index("scheduling_time_slots_institution_idx").on(table.tenantId, table.institutionId, table.startsAt),
    check("scheduling_time_slots_order_check", sql`${table.endsAt} > ${table.startsAt}`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** One weekly lesson of a class in a term. The unique indexes make double booking impossible. */
export const timetableEntries = schedulingSchema.table(
  "timetable_entries",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    academicPeriodId: t
      .uuid()
      .notNull()
      .references(() => academicPeriods.id, { onDelete: "cascade" }),
    classGroupId: t
      .uuid()
      .notNull()
      .references(() => classGroups.id, { onDelete: "cascade" }),
    slotId: t
      .uuid()
      .notNull()
      .references(() => timeSlots.id, { onDelete: "restrict" }),
    /** ISO weekday, 1 = Monday. */
    weekday: t.smallint().notNull(),
    courseId: t
      .uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    /** `identity.users.id`, by value. */
    teacherUserId: t.uuid(),
    room: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("scheduling_entries_class_unique").on(
      table.tenantId,
      table.academicPeriodId,
      table.classGroupId,
      table.weekday,
      table.slotId,
    ),
    uniqueIndex("scheduling_entries_teacher_unique")
      .on(table.tenantId, table.academicPeriodId, table.teacherUserId, table.weekday, table.slotId)
      .where(sql`${table.teacherUserId} is not null`),
    uniqueIndex("scheduling_entries_room_unique")
      .on(table.tenantId, table.academicPeriodId, sql`lower(${table.room})`, table.weekday, table.slotId)
      .where(sql`${table.room} is not null`),
    index("scheduling_entries_teacher_idx").on(table.tenantId, table.teacherUserId, table.weekday),
    index("scheduling_entries_slot_idx").on(table.slotId),
    index("scheduling_entries_course_idx").on(table.courseId),
    check("scheduling_entries_weekday_check", sql`${table.weekday} between 1 and 7`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** A row exists while a term's timetable is visible to teachers and families. */
export const timetablePublications = schedulingSchema.table(
  "timetable_publications",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    academicPeriodId: t
      .uuid()
      .notNull()
      .references(() => academicPeriods.id, { onDelete: "cascade" }),
    /** `identity.users.id`, by value. */
    publishedByUserId: t.uuid().notNull(),
    publishedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("scheduling_publications_period_unique").on(table.tenantId, table.academicPeriodId),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type TimeSlotRow = typeof timeSlots.$inferSelect;
export type TimetableEntryRow = typeof timetableEntries.$inferSelect;
