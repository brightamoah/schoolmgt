import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { educationLevels } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "../student/learners";
import { guardianRelationshipEnum, learnerSexEnum, residencyEnum } from "../student/schema";
import { intakes } from "./intakes";
import { admissionsSchema, applicationSourceEnum, applicationStatusEnum } from "./schema";

/** What a family submitted, kept as they wrote it. Enrolling copies it to a learner and guardian. */
export const applications = admissionsSchema.table(
  "applications",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    intakeId: t.uuid().notNull().references(() => intakes.id, { onDelete: "restrict" }),
    levelId: t.uuid().notNull().references(() => educationLevels.id, { onDelete: "restrict" }),
    reference: t.text().notNull(),
    source: applicationSourceEnum().notNull(),
    status: applicationStatusEnum().notNull().default("submitted"),
    firstName: t.text().notNull(),
    middleName: t.text(),
    lastName: t.text().notNull(),
    dateOfBirth: t.date().notNull(),
    sex: learnerSexEnum(),
    nationality: t.text(),
    residency: residencyEnum().notNull().default("day"),
    previousSchool: t.text(),
    guardianFirstName: t.text().notNull(),
    guardianLastName: t.text().notNull(),
    guardianRelationship: guardianRelationshipEnum().notNull(),
    /** E.164. */
    guardianPhone: t.text().notNull(),
    guardianEmail: t.text(),
    guardianOccupation: t.text(),
    guardianAddress: t.text(),
    message: t.text(),
    /** Last day to accept the offer. */
    offerExpiresOn: t.date(),
    /** Written for the family with the latest decision. */
    decisionNote: t.text(),
    learnerId: t.uuid().references(() => learners.id, { onDelete: "restrict" }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("admissions_applications_reference_unique").on(table.tenantId, table.institutionId, table.reference),
    // One live application per child and intake.
    uniqueIndex("admissions_applications_child_unique")
      .on(table.tenantId, table.intakeId, sql`lower(${table.firstName})`, sql`lower(${table.lastName})`, table.dateOfBirth)
      .where(sql`${table.status} not in ('declined', 'rejected', 'withdrawn')`),
    uniqueIndex("admissions_applications_learner_unique").on(table.tenantId, table.learnerId),
    index("admissions_applications_intake_idx").on(table.tenantId, table.intakeId, table.status),
    index("admissions_applications_institution_idx").on(table.tenantId, table.institutionId, table.status),
    check("admissions_applications_enrolled_check", sql`(${table.status} = 'enrolled') = (${table.learnerId} is not null)`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Every status change, who made it and the internal note. */
export const applicationEvents = admissionsSchema.table(
  "application_events",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    applicationId: t.uuid().notNull().references(() => applications.id, { onDelete: "cascade" }),
    fromStatus: applicationStatusEnum(),
    toStatus: applicationStatusEnum().notNull(),
    /** Null when the family did it. */
    actorUserId: t.uuid(),
    note: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    index("admissions_application_events_idx").on(table.tenantId, table.applicationId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/** Private links families follow their application with. Only the hash is stored. */
export const applicationTokens = admissionsSchema.table(
  "application_tokens",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    applicationId: t.uuid().notNull().references(() => applications.id, { onDelete: "cascade" }),
    tokenHash: t.text().notNull(),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("admissions_application_tokens_hash_unique").on(table.tokenHash),
    index("admissions_application_tokens_application_idx").on(table.tenantId, table.applicationId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/** Per-school, per-year counters behind application references. */
export const applicationCounters = admissionsSchema.table(
  "application_counters",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    year: t.smallint().notNull(),
    lastValue: t.integer().notNull().default(0),
  }),
  table => [
    uniqueIndex("admissions_application_counters_unique").on(table.tenantId, table.institutionId, table.year),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type Application = typeof applications.$inferSelect;
