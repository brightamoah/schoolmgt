import { idParamsSchema, saveCustomRoleWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { countRoleMembers, lockCustomRole, updateCustomRole } from "../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { isUniqueViolation } from "../../../../../utils/people";
import { requireCoverage, roleNameTaken, roleNotFound, toCustomRole } from "../../../../../utils/roles";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Change a custom role",
    operationId: "updateRole",
    responses: {
      200: { description: "Role updated" },
      403: { description: "FORBIDDEN or ROLE_EXCEEDS_ACCESS" },
      404: { description: "ROLE_NOT_FOUND" },
      409: { description: "ROLE_NAME_TAKEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveCustomRoleWithSessionRequestSchema.parse);
  const db = getDatabase(event);

  return withTenant(db, input.tenant_id, async (tx) => {
    const { user, permissions } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "roles.manage");

    const current = await lockCustomRole(tx, input.tenant_id, id);
    if (!current) throw roleNotFound();
    requireCoverage(permissions, current.permissions, input.permissions);

    try {
      const role = await updateCustomRole(tx, input.tenant_id, id, {
        name: input.name,
        description: input.description,
        permissions: input.permissions,
        updatedByUserId: user.id,
      });
      if (!role) throw roleNotFound();
      const counts = await countRoleMembers(tx, input.tenant_id);
      return {
        data: toCustomRole(role, counts.find(row => row.roleId === id)?.count ?? 0),
      };
    }
    catch (error) {
      if (isUniqueViolation(error)) throw roleNameTaken();
      throw error;
    }
  });
});
