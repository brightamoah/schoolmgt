import { accountSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Profile of the signed-in user",
    operationId: "getAccountProfile",
    responses: {
      200: { description: "Profile" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const db = getDatabase(event);

  const { user, membership } = await withTenant(db, query.tenant_id, tx =>
    requireSessionUser(tx, query.session_id, query.tenant_id));

  return {
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: membership.role,
      email_verified: user.emailVerifiedAt !== null,
      member_since: membership.createdAt.toISOString(),
      last_login_at: user.lastLoginAt?.toISOString() ?? null,
      date_of_birth: membership.dateOfBirth,
      dashboard_layout: membership.dashboardLayout,
    },
  };
});
