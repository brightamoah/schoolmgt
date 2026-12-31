import { accountSessionQuerySchema, staffRoles } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listActiveStaff } from "../../../../queries/identity/memberships";
import { requirePermission, requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";
import { schoolScopeOf } from "../../../../utils/schools";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Active staff for pickers",
    description: "Active members with staff roles, ordered by name (at most 500).",
    operationId: "listStaffOptions",
    responses: {
      200: { description: "Staff options" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN: needs people.view or a permission that assigns staff" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const db = getDatabase(event);

  const rows = await withTenant(db, query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.view", "academics.manage", "schedule.manage", "organisation.manage", "audit.view");
    return listActiveStaff(tx, query.tenant_id, staffRoles);
  });

  return {
    data: rows.flatMap((row) => {
      const membership = row.memberships[0];
      return membership
        ? [
            {
              user_id: row.id,
              name: row.name,
              role: membership.role,
              institution_ids: schoolScopeOf(membership),
            },
          ]
        : [];
    }),
  };
});
