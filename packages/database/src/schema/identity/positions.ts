import { sql } from "drizzle-orm";
import { check, foreignKey, index, uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { identitySchema, memberships } from "./users";

/** A post in the organogram. It exists whether or not somebody holds it. */
export const positions = identitySchema.table(
  "positions",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    /** `tenant.institutions.id`, by value; null serves every school of the tenant. */
    institutionId: t.uuid(),
    title: t.text().notNull(),
    department: t.text(),
    /** The position it reports to; null at the top. Cycles are refused when saving. */
    parentId: t.uuid(),
    sequence: t.integer().notNull().default(0),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("identity_positions_tenant_id_unique").on(table.tenantId, table.id),
    index("identity_positions_parent_idx").on(table.tenantId, table.parentId, table.sequence),
    foreignKey({
      name: "positions_parent_fkey",
      columns: [table.tenantId, table.parentId],
      foreignColumns: [table.tenantId, table.id],
    }),
    check("identity_positions_parent_check", sql`${table.parentId} <> ${table.id}`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId, { shared: true }),
  ],
);

/** Who holds a position. Several people may share one; none means it is vacant. */
export const positionHolders = identitySchema.table(
  "position_holders",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    positionId: t.uuid().notNull(),
    userId: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("identity_position_holders_unique").on(table.tenantId, table.positionId, table.userId),
    index("identity_position_holders_user_idx").on(table.tenantId, table.userId),
    foreignKey({
      name: "position_holders_position_fkey",
      columns: [table.tenantId, table.positionId],
      foreignColumns: [positions.tenantId, positions.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "position_holders_membership_fkey",
      columns: [table.tenantId, table.userId],
      foreignColumns: [memberships.tenantId, memberships.userId],
    }).onDelete("cascade"),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type PositionRow = typeof positions.$inferSelect;
