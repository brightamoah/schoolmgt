import type { CustomRole, MembershipRole, Permission, RoleCatalogue } from "@athena/contracts";
import type { Role } from "@athena/database";
import {
  coversPermissions,
  customisableRoleSchema,
  permissionsForRole,
  staffRoles,
} from "@athena/contracts";
import { HTTPError } from "nitro";

export function toCustomRole(role: Role, memberCount: number): CustomRole {
  return {
    id: role.id,
    name: role.name ?? "",
    description: role.description,
    permissions: role.permissions,
    member_count: memberCount,
    updated_at: role.updatedAt.toISOString(),
  };
}

/** Every staff role the tenant can use: the built-in ones as it changed them, then its own. */
export function toRoleCatalogue(
  rows: readonly Role[],
  membersByRole: ReadonlyMap<MembershipRole, number>,
  membersByCustomRole: ReadonlyMap<string, number>,
): RoleCatalogue {
  const overrides = new Map(rows.flatMap(row => row.systemRole
    ? [
        [row.systemRole, row.permissions] as const,
      ]
    : []));

  return {
    built_in: staffRoles.map(role => ({
      role,
      permissions: [
        ...permissionsForRole(role, overrides.get(role)),
      ],
      customised: overrides.has(role),
      editable: customisableRoleSchema.safeParse(role).success,
      member_count: membersByRole.get(role) ?? 0,
    })),
    custom: rows
      .filter(row => row.systemRole === null)
      .map(row => toCustomRole(row, membersByCustomRole.get(row.id) ?? 0)),
  };
}

/** Rejects handing out, changing or taking away access the actor does not hold themselves. */
export function requireCoverage(granted: readonly Permission[], ...sets: (readonly Permission[])[]): void {
  if (!sets.every(required => coversPermissions(granted, required))) {
    throw new HTTPError({
      status: 403,
      statusText: "ROLE_EXCEEDS_ACCESS",
      message: "This role includes access you do not have, so you cannot give, change or remove it.",
    });
  }
}

export function roleNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "ROLE_NOT_FOUND",
    message: "This role no longer exists.",
  });
}

export function roleNameTaken() {
  return new HTTPError({
    status: 409,
    statusText: "ROLE_NAME_TAKEN",
    message: "Another role already has this name.",
  });
}
