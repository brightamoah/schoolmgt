import { builtInRoleParamsSchema, permissionsForRole, saveBuiltInRoleWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findRoleOverride, saveRoleOverride } from "../../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../../utils/accountSession";
import { getDatabase } from "../../../../../../utils/db";
import { requireCoverage } from "../../../../../../utils/roles";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Change a built-in role's permissions, or restore the defaults",
    operationId: "saveBuiltInRole",
    responses: {
      200: { description: "Role saved" },
      403: { description: "FORBIDDEN or ROLE_EXCEEDS_ACCESS" },
    },
  },
});

export default defineHandler(async (event) => {
  const { role } = await getValidatedRouterParams(event, builtInRoleParamsSchema.parse);
  const input = await readValidatedBody(event, saveBuiltInRoleWithSessionRequestSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, input.tenant_id, async (tx) => {
    const { user, permissions } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    requirePermission(permissions, "roles.manage");

    const override = await findRoleOverride(tx, input.tenant_id, role);
    requireCoverage(
      permissions,
      permissionsForRole(role, override),
      permissionsForRole(role, input.permissions),
    );
    await saveRoleOverride(tx, {
      tenantId: input.tenant_id,
      systemRole: role,
      permissions: input.permissions,
      updatedByUserId: user.id,
    });
  });

  return { ok: true as const };
});
