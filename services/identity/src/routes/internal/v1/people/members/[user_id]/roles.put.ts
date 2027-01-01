import { isStaffRole, memberParamsSchema, setMemberRolesWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findMember } from "../../../../../../queries/identity/memberships";
import { lockCustomRole, replaceRoleAssignments } from "../../../../../../queries/identity/roles";
import { memberPermissions, permissionsAt } from "../../../../../../utils/access";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { getDatabase } from "../../../../../../utils/db";
import { toMember } from "../../../../../../utils/people";
import { requireCoverage, roleNotFound } from "../../../../../../utils/roles";
import { requireSchools, schoolNotAllowed } from "../../../../../../utils/schools";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Set the custom roles a member holds",
    operationId: "setMemberRoles",
    responses: {
      200: { description: "Member updated" },
      403: { description: "FORBIDDEN or ROLE_EXCEEDS_ACCESS" },
      404: { description: "MEMBER_NOT_FOUND or ROLE_NOT_FOUND" },
      409: { description: "SELF_CHANGE or NOT_STAFF" },
    },
  },
});

function denied(status: number, statusText: string, message: string) {
  return new HTTPError({ status, statusText, message });
}

export default defineHandler(async (event) => {
  const { user_id: userId } = await getValidatedRouterParams(event, memberParamsSchema.parse);
  const input = await readValidatedBody(event, setMemberRolesWithSessionRequestSchema.parse);
  const db = getDatabase(event);

  const updated = await withTenant(db, input.tenant_id, async (tx) => {
    const { user: actor, membership, permissions, schools } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "people.manage", "roles.manage");
    if (actor.id === userId) throw denied(409, "SELF_CHANGE", "You cannot change your own roles.");

    const target = await findMember(tx, input.tenant_id, userId);
    const current = target?.memberships[0];
    if (!target || !current) throw denied(404, "MEMBER_NOT_FOUND", "This person is not a member of the institution.");
    if (!isStaffRole(current.role) || current.status === "invited") {
      throw denied(409, "NOT_STAFF", "Only active staff can hold these roles.");
    }
    if (current.role === "tenant_admin" && membership.role !== "tenant_admin") {
      throw denied(403, "ROLE_NOT_ALLOWED", "You cannot change this person's roles.");
    }

    requireSchools(schools, current.institutionIds);

    // Sorted so concurrent requests take the locks in the same order.
    for (const item of input.roles.toSorted((a, b) => a.role_id.localeCompare(b.role_id))) {
      const role = await lockCustomRole(tx, input.tenant_id, item.role_id);
      if (!role) throw roleNotFound();
      if (item.institution_ids.some(id => !current.institutionIds.includes(id))) throw schoolNotAllowed();
      requireCoverage(permissions, role.permissions);
      // Nobody hands out in a school what they may not do there themselves.
      for (const id of item.institution_ids.length > 0
        ? item.institution_ids
        : current.institutionIds) {
        requireCoverage(permissionsAt(membership, id), role.permissions);
      }
    }
    requireCoverage(permissions, memberPermissions(current));

    await replaceRoleAssignments(tx, {
      tenantId: input.tenant_id,
      userId,
      assignments: input.roles.map(item => ({ roleId: item.role_id, institutionIds: item.institution_ids })),
      assignedByUserId: actor.id,
    });
    return findMember(tx, input.tenant_id, userId);
  });

  const member = updated && toMember(updated);
  if (!member) throw denied(404, "MEMBER_NOT_FOUND", "This person is not a member of the institution.");
  return { data: member };
});
