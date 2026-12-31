import { sql } from "drizzle-orm";
import { index, uniqueIndex } from "drizzle-orm/pg-core";
import { learnerScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { learners } from "./learners";
import { guardianRelationshipEnum, studentSchema } from "./schema";

/** A parent, guardian or sponsor. Tenant-wide so siblings in any school share one record. */
export const guardians = studentSchema.table(
  "guardians",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    /** Mr, Mrs, Dr, Rev, Alhaji… */
    title: t.text(),
    firstName: t.text().notNull(),
    lastName: t.text().notNull(),
    /** Normalised to E.164 (`+233241234567`). */
    phone: t.text().notNull(),
    altPhone: t.text(),
    email: t.text(),
    occupation: t.text(),
    address: t.text(),
    preferredLanguage: t.text(),
    /** identity.users id (by value) once the guardian has portal access. */
    userId: t.uuid(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    index("student_guardians_phone_idx").on(table.tenantId, table.phone),
    index("student_guardians_user_idx").on(table.tenantId, table.userId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/** How a guardian relates to a learner and what they may do. */
export const learnerGuardians = studentSchema.table(
  "learner_guardians",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    learnerId: t
      .uuid()
      .notNull()
      .references(() => learners.id, { onDelete: "cascade" }),
    guardianId: t
      .uuid()
      .notNull()
      .references(() => guardians.id, { onDelete: "restrict" }),
    relationship: guardianRelationshipEnum().notNull(),
    isPrimary: t.boolean().notNull().default(false),
    isEmergencyContact: t.boolean().notNull().default(false),
    isFeePayer: t.boolean().notNull().default(false),
    canPickUp: t.boolean().notNull().default(true),
    livesWith: t.boolean().notNull().default(false),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("student_learner_guardians_unique").on(table.tenantId, table.learnerId, table.guardianId),
    // At most one primary contact per learner.
    uniqueIndex("student_learner_guardians_one_primary")
      .on(table.tenantId, table.learnerId)
      .where(sql`${table.isPrimary}`),
    index("student_learner_guardians_guardian_idx").on(table.tenantId, table.guardianId),
    tenantIsolationPolicy(table.tenantId),
    learnerScopePolicy(table.learnerId),
  ],
);

export type Guardian = typeof guardians.$inferSelect;
export type LearnerGuardian = typeof learnerGuardians.$inferSelect;
