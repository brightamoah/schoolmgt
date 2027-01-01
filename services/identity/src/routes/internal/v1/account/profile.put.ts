import { isStaffRole, updateProfileWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { updateMembership } from "../../../../queries/identity/memberships";
import { updateUserName } from "../../../../queries/identity/users";
import { requireSessionUser } from "../../../../utils/accountSession";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Update the signed-in user's display name",
    operationId: "updateAccountProfile",
    responses: {
      200: { description: "Profile updated" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, updateProfileWithSessionRequestSchema.parse);
  const db = getDatabase(event);

  const updated = await withTenant(db, input.tenant_id, async (tx) => {
    const { user, membership } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    if (input.date_of_birth !== undefined && isStaffRole(membership.role)) {
      await updateMembership(tx, { tenantId: input.tenant_id, userId: user.id, dateOfBirth: input.date_of_birth });
    }
    return updateUserName(tx, user.id, input.name);
  });

  return {
    data: { name: updated?.name ?? input.name },
  };
});
