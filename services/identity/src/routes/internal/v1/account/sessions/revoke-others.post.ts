import { accountSessionSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { revokeOtherTenantSessions } from "../../../../../queries/identity/sessions";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Sign out every other session of the signed-in user in this tenant",
    operationId: "revokeOtherAccountSessions",
    responses: {
      200: { description: "Other sessions revoked" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, accountSessionSchema.parse);
  const db = getDatabase(event);

  const revoked = await withTenant(db, input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    return revokeOtherTenantSessions(tx, {
      keepSessionId: input.session_id,
      userId: user.id,
      tenantId: input.tenant_id,
    });
  });

  return { ok: true, revoked };
});
