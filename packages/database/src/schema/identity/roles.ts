import { sql } from "drizzle-orm";
import { check, foreignKey, index, uniqueIndex } from "drizzle-orm/pg-core";
import { peopleScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { identitySchema, membershipRoleEnum, memberships, users } from "./users";

/** Mirrors `permissionSchema` in `@athena/contracts`. */
export const permissionEnum = identitySchema.enum("permission", [
  "settings.manage",
  "people.view",
  "people.manage",
  "organisation.view",
  "organisation.manage",
  "roles.manage",
  "academics.view",
  "academics.manage",
  "schedule.manage",
  "learners.view",
  "learners.manage",
  "attendance.take",
  "attendance.view",
  "attendance.manage",
  "assessment.enter",
  "assessment.view",
  "assessment.manage",
  "admissions.view",
  "admissions.manage",
  "announcements.manage",
  "finance.view",
  "finance.collect",
  "finance.manage",
  "requests.manage",
  "audit.view",
]);

/**
 * A tenant's own roles. A row with `system_role` replaces the default permissions of that built-in
 * role in this tenant (deleting it restores the defaults); every other row is a custom role that is
 * given to members through `role_assignments`.
 */
export const roles = identitySchema.table(
  "roles",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    systemRole: membershipRoleEnum(),
    /** Null exactly when `system_role` is set: built-in roles take their translated name. */
    name: t.text(),
    description: t.text(),
    permissions: permissionEnum().array().notNull(),
    updatedByUserId: t.uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("identity_roles_tenant_id_unique").on(table.tenantId, table.id),
    uniqueIndex("identity_roles_name_unique").on(table.tenantId, sql`lower(${table.name})`),
    uniqueIndex("identity_roles_system_role_unique").on(table.tenantId, table.systemRole),
    check("identity_roles_kind_check", sql`(${table.systemRole} is null) <> (${table.name} is null)`),
    tenantIsolationPolicy(table.tenantId),
  ],
);

/** Custom roles held by a member. The composite keys keep both sides in the same tenant. */
export const roleAssignments = identitySchema.table(
  "role_assignments",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    userId: t.uuid().notNull(),
    roleId: t.uuid().notNull(),
    /** `tenant.institutions.id`, by value; empty for all the schools of the member. */
    institutionIds: t.uuid().array().notNull().default(sql`'{}'`),
    assignedByUserId: t.uuid().references(() => users.id, { onDelete: "set null" }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("identity_role_assignments_unique").on(table.tenantId, table.userId, table.roleId),
    index("identity_role_assignments_role_idx").on(table.tenantId, table.roleId),
    foreignKey({
      name: "role_assignments_membership_fkey",
      columns: [table.tenantId, table.userId],
      foreignColumns: [memberships.tenantId, memberships.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "role_assignments_role_fkey",
      columns: [table.tenantId, table.roleId],
      foreignColumns: [roles.tenantId, roles.id],
    }).onDelete("cascade"),
    tenantIsolationPolicy(table.tenantId),
    // A role somebody has in another school is not shown, and so never removed by accident.
    peopleScopePolicy(table.institutionIds),
  ],
);

export type Role = typeof roles.$inferSelect;
export type RoleAssignment = typeof roleAssignments.$inferSelect;
