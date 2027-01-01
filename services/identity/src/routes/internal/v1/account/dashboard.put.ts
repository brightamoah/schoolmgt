import { saveDashboardLayoutWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { updateMembership } from "../../../../queries/identity/memberships";
import { requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Keep how the signed-in user arranged their dashboard",
    operationId: "saveDashboardLayout",
    responses: {
      200: { description: "Saved" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveDashboardLayoutWithSessionRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    await updateMembership(tx, { tenantId: input.tenant_id, userId: user.id, dashboardLayout: input.layout });
  });
  return { ok: true as const };
});
