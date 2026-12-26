import { accountSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countActiveMembersByRole } from "../../../../../queries/identity/memberships";
import { countRoleMembers, listRoles } from "../../../../../queries/identity/roles";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { toRoleCatalogue } from "../../../../../utils/roles";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Built-in and custom roles with their permissions",
    operationId: "listRoles",
    responses: {
      200: { description: "Roles" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const db = getDatabase(event);

  return withTenant(db, query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.view", "people.manage", "roles.manage");

    // Sequential: queries in one transaction share a single connection.
    const rows = await listRoles(tx, query.tenant_id);
    const byRole = await countActiveMembersByRole(tx, query.tenant_id);
    const byCustomRole = await countRoleMembers(tx, query.tenant_id);
    return {
      data: toRoleCatalogue(
        rows,
        new Map(byRole.map(row => [row.role, row.count])),
        new Map(byCustomRole.map(row => [row.roleId, row.count])),
      ),
    };
  });
});
