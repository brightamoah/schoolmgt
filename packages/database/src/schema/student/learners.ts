import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { houses } from "./houses";
import { learnerSexEnum, learnerStatusEnum, residencyEnum, studentSchema } from "./schema";

/** A learner (pupil, student) of one institution. */
export const learners = studentSchema.table(
  "learners",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    /** `<institution code>/<year>/<sequence>` unless the school typed its own. */
    admissionNumber: t.text().notNull(),
    firstName: t.text().notNull(),
    /** "Other names" on Ghanaian forms. */
    middleName: t.text(),
    lastName: t.text().notNull(),
    preferredName: t.text(),
    dateOfBirth: t.date(),
    sex: learnerSexEnum(),
    status: learnerStatusEnum().notNull().default("active"),
    statusReason: t.text(),
    admissionDate: t.date().notNull(),
    leftOn: t.date(),
    /** ISO 3166-1 alpha-2, for example `GH`. */
    nationality: t.text(),
    /** Ghana Card PIN, NIN or another national identifier. */
    nationalId: t.text(),
    religion: t.text(),
    homeLanguage: t.text(),
    residency: residencyEnum().notNull().default("day"),
    houseId: t.uuid().references(() => houses.id, { onDelete: "set null" }),
    previousSchool: t.text(),
    /** BECE, WASSCE, IGCSE or another external exam candidate number. */
    examIndexNumber: t.text(),
    /** Sensitive: returned only to people who manage learners. */
    medicalNotes: t.text(),
    specialNeeds: t.text(),
    /** `r2://files/tenants/<tenant>/learners/<file>` in the private bucket; never sent to a browser. */
    photoRef: t.text(),
    /** identity.users id (by value) once the learner has their own portal account. */
    userId: t.uuid(),
    /** Goes up with every change of the details, so an edit made without internet never overwrites a newer one. */
    version: t.integer().notNull().default(1),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("student_learners_admission_number_unique").on(
      table.tenantId,
      table.institutionId,
      table.admissionNumber,
    ),
    index("student_learners_institution_name_idx").on(table.tenantId, table.institutionId, table.lastName, table.firstName),
    index("student_learners_institution_status_idx").on(table.tenantId, table.institutionId, table.status),
    index("student_learners_house_idx").on(table.houseId),
    check("student_learners_nationality_check", sql`${table.nationality} is null or ${table.nationality} ~ '^[A-Z]{2}$'`),
    check("student_learners_left_check", sql`${table.leftOn} is null or ${table.leftOn} >= ${table.admissionDate}`),
    uniqueIndex("student_learners_user_unique")
      .on(table.tenantId, table.userId)
      .where(sql`${table.userId} is not null`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Per-institution, per-year counter behind generated admission numbers; bumped with one upsert. */
export const admissionCounters = studentSchema.table(
  "admission_counters",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    year: t.smallint().notNull(),
    lastValue: t.integer().notNull().default(0),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("student_admission_counters_unique").on(table.tenantId, table.institutionId, table.year),
    check("student_admission_counters_value_check", sql`${table.lastValue} >= 0`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type Learner = typeof learners.$inferSelect;
export type AdmissionCounter = typeof admissionCounters.$inferSelect;
