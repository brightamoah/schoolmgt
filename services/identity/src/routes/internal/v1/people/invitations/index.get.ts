import { invitationListWithSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listInvitations } from "../../../../../queries/identity/invitations";
import { requirePermission, requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { toInvitation } from "../../../../../utils/people";

defineRouteMeta({
  openAPI: {
    tags: ["people"],
    summary: "Invitations of the tenant",
    description:
      "Newest first. By default only pending and expired invitations; `include_closed=true` adds "
      + "accepted and revoked ones.",
    operationId: "listInvitations",
    responses: {
      200: { description: "Invitations" },
      401: { description: "Session is invalid" },
      403: { description: "FORBIDDEN: the role cannot view people" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, invitationListWithSessionQuerySchema.parse);
  const db = getDatabase(event);

  const rows = await withTenant(db, query.tenant_id, async (tx) => {
    const { permissions } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    requirePermission(permissions, "people.view");
    return listInvitations(tx, query.tenant_id, query.include_closed);
  });

  const now = new Date();
  return {
    data: rows.map(row => toInvitation(row, row.invitedBy?.name ?? null, now)),
  };
});
