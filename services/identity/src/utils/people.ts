import type {
  Invitation,
  InvitationStatus,
  Member,
  MemberGroup,
  MembershipRole,
  Permission,
  RoleActor,
} from "@athena/contracts";
import type { MembershipAccess } from "./access";
import { canAssignRole, coversPermissions, hasPermission, staffRoles } from "@athena/contracts";
import { memberCustomRoles } from "./access";

/** Escapes `\`, `%` and `_` so user input matches literally in a `like`/`ilike` pattern. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, character => `\\${character}`);
}

/** Case-insensitive "contains" pattern for `ilike`; undefined for empty input. */
export function toContainsPattern(search: string | undefined): string | undefined {
  const trimmed = search?.trim();
  return trimmed
    ? `%${escapeLikePattern(trimmed)}%`
    : undefined;
}

/** Roles in a directory group; undefined means every role. */
export function rolesForGroup(group: MemberGroup): readonly MembershipRole[] | undefined {
  switch (group) {
    case "staff":
      return staffRoles;
    case "guardians":
      return ["guardian"];
    case "learners":
      return ["learner"];
    case "all":
      return undefined;
  }
}

type InvitationTimestamps = {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
};

export function invitationStatus(invitation: InvitationTimestamps, now: Date = new Date()): InvitationStatus {
  if (invitation.acceptedAt) return "accepted";
  if (invitation.revokedAt) return "revoked";
  if (invitation.expiresAt.getTime() <= now.getTime()) return "expired";
  return "pending";
}

export type MemberChangeInput = {
  actorUserId: string;
  actor: RoleActor;
  targetUserId: string;
  currentRole: MembershipRole;
  /** Everything the member can do now, custom roles included. */
  currentPermissions: readonly Permission[];
  currentStatus: "invited" | "active" | "disabled";
  nextRole?: MembershipRole | undefined;
  /** What `nextRole` allows in this tenant. */
  nextPermissions?: readonly Permission[] | undefined;
};

export type MemberChangeDenial = "FORBIDDEN" | "SELF_CHANGE" | "MEMBER_PENDING" | "ROLE_NOT_ALLOWED";

/**
 * Decides whether the actor may change a member. Returns the reason code when not allowed, or null.
 * Only a tenant admin may touch a tenant admin, and nobody may change someone who holds more access
 * than they do, whether the role or only the status changes.
 */
export function memberChangeDenial(input: MemberChangeInput): MemberChangeDenial | null {
  if (!hasPermission(input.actor.permissions, "people.manage")) return "FORBIDDEN";
  if (input.actorUserId === input.targetUserId) return "SELF_CHANGE";
  if (input.currentStatus === "invited") return "MEMBER_PENDING";

  const roleChanges = input.nextRole !== undefined && input.nextRole !== input.currentRole;
  if (roleChanges) {
    return canAssignRole(
      input.actor,
      { role: input.currentRole, permissions: input.currentPermissions },
      { role: input.nextRole!, permissions: input.nextPermissions ?? [] },
    )
      ? null
      : "ROLE_NOT_ALLOWED";
  }

  if (input.currentRole === "tenant_admin" && input.actor.role !== "tenant_admin") {
    return "ROLE_NOT_ALLOWED";
  }
  if (!coversPermissions(input.actor.permissions, input.currentPermissions)) return "ROLE_NOT_ALLOWED";

  return null;
}

/** True when the change takes an active tenant admin away (demotion or disabling). */
export function removesActiveTenantAdmin(input: {
  currentRole: MembershipRole;
  currentStatus: "invited" | "active" | "disabled";
  nextRole?: MembershipRole | undefined;
  nextStatus?: "active" | "disabled" | undefined;
}): boolean {
  if (input.currentRole !== "tenant_admin" || input.currentStatus !== "active") return false;
  return (input.nextRole !== undefined && input.nextRole !== "tenant_admin") || input.nextStatus === "disabled";
}

type MemberRow = {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  memberships: (MembershipAccess & {
    status: "invited" | "active" | "disabled";
    createdAt: Date;
    institutionIds: string[];
    dateOfBirth: string | null;
  })[];
};

/** Maps a user with their membership in the tenant; null when the membership is missing. */
export function toMember(row: MemberRow): Member | null {
  const membership = row.memberships[0];
  if (!membership) return null;

  return {
    user_id: row.id,
    name: row.name,
    email: row.email,
    role: membership.role,
    custom_roles: memberCustomRoles(membership),
    institution_ids: membership.institutionIds,
    status: membership.status,
    email_verified: row.emailVerifiedAt !== null,
    last_login_at: row.lastLoginAt?.toISOString() ?? null,
    joined_at: membership.createdAt.toISOString(),
    date_of_birth: membership.dateOfBirth,
  };
}

type InvitationRow = InvitationTimestamps & {
  id: string;
  email: string;
  name: string;
  role: MembershipRole;
  lastSentAt: Date;
  createdAt: Date;
  subjectId: string | null;
  institutionIds: string[];
};

export function toInvitation(row: InvitationRow, inviterName: string | null, now: Date = new Date()): Invitation {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status: invitationStatus(row, now),
    invited_by: inviterName,
    expires_at: row.expiresAt.toISOString(),
    last_sent_at: row.lastSentAt.toISOString(),
    created_at: row.createdAt.toISOString(),
    family: row.subjectId !== null,
    institution_ids: row.institutionIds,
  };
}

/** True for a PostgreSQL unique violation, also when wrapped by Drizzle. */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && typeof current === "object" && current !== null; depth++) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
