import type { CustomisableRole, MembershipRole, Permission } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { roleAssignments, roles } from "@athena/database";
import { and, count, eq, isNull, notInArray, sql } from "drizzle-orm";

/** Custom roles and changed built-in roles of the tenant. */
export async function listRoles(db: DbClient, tenantId: string) {
  return db.query.roles.findMany({
    where: { tenantId },
    orderBy: { name: "asc" },
  });
}

/** Members per custom role. */
export async function countRoleMembers(db: DbClient, tenantId: string) {
  return db
    .select({
      roleId: roleAssignments.roleId,
      count: count(),
    })
    .from(roleAssignments)
    .where(eq(roleAssignments.tenantId, tenantId))
    .groupBy(roleAssignments.roleId);
}

export async function findCustomRole(db: DbClient, tenantId: string, id: string) {
  const role = await db.query.roles.findFirst({
    where: {
      id,
      tenantId,
      systemRole: { isNull: true },
    },
  });
  return role ?? null;
}

/**
 * Locks the named custom roles until the transaction ends, so a role cannot gain permissions
 * between the check that the actor may hand it out and the assignment itself. Uses the query
 * builder because the relational API cannot take row locks.
 */
export async function lockCustomRole(db: DbClient, tenantId: string, id: string) {
  const [role] = await db
    .select()
    .from(roles)
    .where(and(eq(roles.id, id), eq(roles.tenantId, tenantId), isNull(roles.systemRole)))
    .for("update");
  return role ?? null;
}

/** The permissions the tenant gave a built-in role, or null when it uses the defaults. */
export async function findRoleOverride(db: DbClient, tenantId: string, systemRole: MembershipRole) {
  const role = await db.query.roles.findFirst({
    where: { tenantId, systemRole },
    columns: { permissions: true },
  });
  return role?.permissions ?? null;
}

type SaveRole = { name: string; description: string | null; permissions: Permission[]; updatedByUserId: string };

export async function createCustomRole(db: DbClient, tenantId: string, input: SaveRole) {
  const [role] = await db.insert(roles).values({ ...input, tenantId }).returning();
  return role!;
}

export async function updateCustomRole(db: DbClient, tenantId: string, id: string, input: SaveRole) {
  const [role] = await db
    .update(roles)
    .set(input)
    .where(and(eq(roles.id, id), eq(roles.tenantId, tenantId), isNull(roles.systemRole)))
    .returning();
  return role ?? null;
}

/** Deletes a custom role; its assignments go with it, which revokes it from everyone. */
export async function deleteCustomRole(db: DbClient, tenantId: string, id: string) {
  await db
    .delete(roles)
    .where(and(eq(roles.id, id), eq(roles.tenantId, tenantId), isNull(roles.systemRole)));
}

/** Changes a built-in role's permissions in the tenant; `null` restores the defaults. */
export async function saveRoleOverride(
  db: DbClient,
  input: { tenantId: string; systemRole: CustomisableRole; permissions: Permission[] | null; updatedByUserId: string },
) {
  const { tenantId, systemRole, permissions, updatedByUserId } = input;
  if (!permissions) {
    await db.delete(roles).where(and(eq(roles.tenantId, tenantId), eq(roles.systemRole, systemRole)));
    return;
  }
  await db
    .insert(roles)
    .values({
      tenantId,
      systemRole,
      permissions,
      updatedByUserId,
    })
    .onConflictDoUpdate({
      target: [roles.tenantId, roles.systemRole],
      set: {
        permissions,
        updatedByUserId,
        updatedAt: new Date(),
      },
    });
}

/** Makes `roleIds` the complete set of custom roles the member holds. */
export async function replaceRoleAssignments(
  db: DbClient,
  input: {
    tenantId: string;
    userId: string;
    assignments: { roleId: string; institutionIds: string[] }[];
    assignedByUserId: string;
  },
) {
  const { tenantId, userId, assignments, assignedByUserId } = input;
  const roleIds = assignments.map(item => item.roleId);
  await db
    .delete(roleAssignments)
    .where(and(
      eq(roleAssignments.tenantId, tenantId),
      eq(roleAssignments.userId, userId),
      roleIds.length > 0
        ? notInArray(roleAssignments.roleId, roleIds)
        : undefined,
    ));
  if (roleIds.length === 0) return;
  await db
    .insert(roleAssignments)
    .values(assignments.map(item => ({
      ...item,
      tenantId,
      userId,
      assignedByUserId,
    })))
    .onConflictDoUpdate({
      target: [roleAssignments.tenantId, roleAssignments.userId, roleAssignments.roleId],
      set: { institutionIds: sql`excluded.institution_ids` },
    });
}
