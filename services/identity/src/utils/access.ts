import type { MemberCustomRole, MembershipRole, Permission, RoleActor } from "@athena/contracts";
import { effectivePermissions } from "@athena/contracts";

/** A membership loaded with `membershipAccess`. */
export type MembershipAccess = {
  role: MembershipRole;
  roleOverride: { permissions: Permission[] } | null;
  roleAssignments: { role: { id: string; name: string | null; permissions: Permission[] } | null }[];
};

export function memberPermissions(membership: MembershipAccess): Permission[] {
  return effectivePermissions(
    membership.role,
    membership.roleOverride
      ? [
          { system_role: membership.role, permissions: membership.roleOverride.permissions },
        ]
      : [],
    membership.roleAssignments.flatMap(({ role }) => role ?? []),
  );
}

export function memberCustomRoles(membership: MembershipAccess): MemberCustomRole[] {
  return membership.roleAssignments
    .flatMap(({ role }) => role?.name
      ? [
          { id: role.id, name: role.name },
        ]
      : [])
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function toRoleActor(membership: MembershipAccess): RoleActor {
  return {
    role: membership.role,
    permissions: memberPermissions(membership),
  };
}
