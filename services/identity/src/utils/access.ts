import type { MemberCustomRole, MembershipRole, Permission, RoleActor } from "@athena/contracts";
import { effectivePermissions } from "@athena/contracts";

/** A membership loaded with `membershipAccess`. */
export type MembershipAccess = {
  role: MembershipRole;
  institutionIds: string[];
  roleOverride: { permissions: Permission[] } | null;
  roleAssignments: {
    institutionIds: string[];
    role: { id: string; name: string | null; permissions: Permission[] } | null;
  }[];
};

/** `at` leaves out roles that do not count in that school. */
function permissionsFrom(membership: MembershipAccess, counts: (institutionIds: string[]) => boolean): Permission[] {
  return effectivePermissions(
    membership.role,
    membership.roleOverride
      ? [
          { system_role: membership.role, permissions: membership.roleOverride.permissions },
        ]
      : [],
    membership.roleAssignments.flatMap(({ institutionIds, role }) => (role && counts(institutionIds)
      ? role
      : [])),
  );
}

/** Everything somebody may do in at least one of their schools. */
export function memberPermissions(membership: MembershipAccess): Permission[] {
  return permissionsFrom(membership, ids =>
    ids.length === 0 || ids.some(id => membership.institutionIds.includes(id)));
}

export function permissionsAt(membership: MembershipAccess, institutionId: string): Permission[] {
  return permissionsFrom(membership, ids => ids.length === 0 || ids.includes(institutionId));
}

/** What somebody may do in each of their schools; null when that is the same everywhere. */
export function permissionsBySchool(membership: MembershipAccess): Record<string, Permission[]> | null {
  if (membership.role === "tenant_admin" || membership.roleAssignments.every(item => item.institutionIds.length === 0)) return null;
  return Object.fromEntries(membership.institutionIds.map(id => [
    id,
    permissionsAt(membership, id),
  ]));
}

export function memberCustomRoles(membership: MembershipAccess): MemberCustomRole[] {
  return membership.roleAssignments
    .flatMap(({ role, institutionIds }) => role?.name
      ? [
          { id: role.id, name: role.name, institution_ids: institutionIds },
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
