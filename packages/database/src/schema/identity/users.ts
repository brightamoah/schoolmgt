import { sql } from "drizzle-orm";
import { index, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";
import { ownRow, peopleScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";

export const identitySchema = snakeCase.schema("identity");

export const userStatusEnum = identitySchema.enum("user_status", [
  "invited",
  "active",
  "suspended",
  "deactivated",
]);

export const membershipRoleEnum = identitySchema.enum("membership_role", [
  "tenant_admin",
  "institution_admin",
  "principal",
  "registrar",
  "admissions_officer",
  "teacher",
  "teaching_assistant",
  "finance_officer",
  "bursar",
  "hr_officer",
  "payroll_officer",
  "librarian",
  "transport_manager",
  "hostel_warden",
  "nurse",
  "counselor",
  "guardian",
  "learner",
  "auditor",
  "integration",
  "staff",
]);

export const membershipStatusEnum = identitySchema.enum("membership_status", [
  "invited",
  "active",
  "disabled",
]);

export const users = identitySchema.table("users", t => ({
  id: t.uuid().primaryKey().default(sql`uuidv7()`),
  email: t.text().notNull().unique(),
  passwordHash: t.text().notNull(),
  name: t.text().notNull(),
  status: userStatusEnum().notNull().default("active"),
  emailVerifiedAt: t.timestamp({ withTimezone: true }),
  lastLoginAt: t.timestamp({ withTimezone: true }),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));

export const memberships = identitySchema.table(
  "memberships",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    userId: t
      .uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: membershipRoleEnum().notNull().default("learner"),
    status: membershipStatusEnum().notNull().default("active"),
    /** Schools (`tenant.institutions.id`, by value) this person belongs to. Tenant admins belong to all, whatever is here. */
    institutionIds: t.uuid().array().notNull().default(sql`'{}'`),
    /** Staff only, for birthdays. Moves to the staff file once that exists. */
    dateOfBirth: t.date({ mode: "string" }),
    /** How they arranged their dashboard (`dashboardLayoutSchema`); null for the normal order. */
    dashboardLayout: t.jsonb().$type<Record<string, string[]>>(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("identity_memberships_tenant_user_unique").on(table.tenantId, table.userId),
    index("identity_memberships_user_idx").on(table.userId),
    tenantIsolationPolicy(table.tenantId, table.userId),
    peopleScopePolicy(table.institutionIds, sql`${table.role} = 'tenant_admin' or ${ownRow(table.userId)}`),
  ],
);

export type User = typeof users.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
