import { accountSessionQuerySchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deleteCustomRole, lockCustomRole } from "../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { requireCoverage, roleNotFound } from "../../../../../utils/roles";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Delete a custom role and revoke it from everyone",
    operationId: "deleteRole",
    responses: {
      200: { description: "Role deleted" },
      403: { description: "FORBIDDEN or ROLE_EXCEEDS_ACCESS" },
      404: { description: "ROLE_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const db = getDatabase(event);

  await withTenant(db, query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "roles.manage");

    const current = await lockCustomRole(tx, query.tenant_id, id);
    if (!current) throw roleNotFound();
    requireCoverage(permissions, current.permissions);
    await deleteCustomRole(tx, query.tenant_id, id);
  });

  return { ok: true as const };
});
