import { saveCustomRoleWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createCustomRole } from "../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { isUniqueViolation } from "../../../../../utils/people";
import { requireCoverage, roleNameTaken, toCustomRole } from "../../../../../utils/roles";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Create a custom role",
    operationId: "createRole",
    responses: {
      200: { description: "Role created" },
      403: { description: "FORBIDDEN or ROLE_EXCEEDS_ACCESS" },
      409: { description: "ROLE_NAME_TAKEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveCustomRoleWithSessionRequestSchema.parse);
  const db = getDatabase(event);

  return withTenant(db, input.tenant_id, async (tx) => {
    const { user, permissions } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "roles.manage");
    requireCoverage(permissions, input.permissions);

    try {
      const role = await createCustomRole(tx, input.tenant_id, {
        name: input.name,
        description: input.description,
        permissions: input.permissions,
        updatedByUserId: user.id,
      });
      return {
        data: toCustomRole(role, 0),
      };
    }
    catch (error) {
      if (isUniqueViolation(error)) throw roleNameTaken();
      throw error;
    }
  });
});
