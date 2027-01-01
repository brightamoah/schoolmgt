import {
  isStaffRole,
  memberParamsSchema,
  permissionsForRole,
  updateMemberWithSessionRequestSchema,
} from "@athena/contracts";
import { acrossSchools, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import {
  findMember,
  lockActiveTenantAdmins,
  updateMembership,
} from "../../../../../queries/identity/memberships";
import { findRoleOverride, replaceRoleAssignments } from "../../../../../queries/identity/roles";
import { revokeUserTenantSessions } from "../../../../../queries/identity/sessions";
import { memberPermissions } from "../../../../../utils/access";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { memberDenied, memberNotFound } from "../../../../../utils/memberErrors";
import { memberChangeDenial, removesActiveTenantAdmin, toMember } from "../../../../../utils/people";
import { requireSchools, resolveSchools } from "../../../../../utils/schools";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Change a member's role or status",
    description: "Disabling a member also signs out their sessions in this tenant.",
    operationId: "updateMember",
    responses: {
      200: { description: "Member updated" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN, ROLE_NOT_ALLOWED or SCHOOL_NOT_ALLOWED" },
      404: { description: "MEMBER_NOT_FOUND" },
      409: { description: "SELF_CHANGE, MEMBER_PENDING, SCHOOL_REQUIRED or LAST_ADMIN" },
    },
  },
});

export default defineHandler(async (event) => {
  const params = await getValidatedRouterParams(event, memberParamsSchema.parse);
  const input = await readValidatedBody(event, updateMemberWithSessionRequestSchema.parse);
  const db = getDatabase(event);

  const updated = await withTenant(db, input.tenant_id, async (tx) => {
    const { user: actor, membership: actorMembership, permissions, schools } = await requireSessionUser(
      tx,
      input.session_id,
      input.tenant_id,
    );
    requirePermission(permissions, "people.manage");

    const target = await findMember(tx, input.tenant_id, params.user_id);
    const current = target?.memberships[0];
    if (!target || !current) throw memberNotFound();

    const denial = memberChangeDenial({
      actorUserId: actor.id,
      actor: { role: actorMembership.role, permissions },
      targetUserId: target.id,
      currentRole: current.role,
      currentPermissions: memberPermissions(current),
      currentStatus: current.status,
      nextRole: input.role,
      nextPermissions: input.role
        ? permissionsForRole(input.role, await findRoleOverride(tx, input.tenant_id, input.role))
        : undefined,
    });
    if (denial) throw memberDenied(denial);
    // The role and status count in every school of the person, so the actor needs all of them.
    if (input.role || input.status) requireSchools(schools, current.institutionIds);
    const nextRole = input.role ?? current.role;
    const institutionIds = isStaffRole(nextRole) && nextRole !== "tenant_admin" && (input.role || input.institution_ids)
      ? await resolveSchools(tx, input.tenant_id, {
          scope: schools,
          requested: input.institution_ids ?? current.institutionIds,
          current: current.institutionIds,
        })
      : null;

    const change = {
      currentRole: current.role,
      currentStatus: current.status,
      nextRole: input.role,
      nextStatus: input.status,
    };
    if (removesActiveTenantAdmin(change)) {
      // Row locks serialize concurrent demotions so two admins cannot remove each other.
      const admins = await lockActiveTenantAdmins(tx, input.tenant_id);
      if (!admins.some(admin => admin.userId !== target.id)) {
        throw new HTTPError({
          status: 409,
          statusText: "LAST_ADMIN",
          message: "The institution must keep at least one active tenant administrator.",
        });
      }
    }

    // Someone taken out of the actor's own school is no longer visible to them afterwards.
    const membership = await acrossSchools(tx, () => updateMembership(tx, {
      tenantId: input.tenant_id,
      userId: target.id,
      role: input.role,
      status: input.status,
      institutionIds: institutionIds ?? undefined,
      dateOfBirth: isStaffRole(nextRole)
        ? input.date_of_birth
        : undefined,
    }));
    if (!membership) throw memberNotFound();

    // Families never hold staff roles, so moving someone out of the staff revokes theirs.
    const leavesStaff = !isStaffRole(membership.role) && current.roleAssignments.length > 0;
    if (leavesStaff) {
      await replaceRoleAssignments(tx, {
        tenantId: input.tenant_id,
        userId: target.id,
        assignments: [],
        assignedByUserId: actor.id,
      });
    }

    if (membership.status === "disabled") {
      await revokeUserTenantSessions(tx, target.id, input.tenant_id);
    }

    return {
      ...target,
      memberships: [
        {
          ...membership,
          roleOverride: null,
          roleAssignments: leavesStaff
            ? []
            : current.roleAssignments,
        },
      ],
    };
  });

  const member = toMember(updated);
  if (!member) throw memberNotFound();
  return { data: member };
});
