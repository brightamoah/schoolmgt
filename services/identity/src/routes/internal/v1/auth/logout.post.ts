import { logoutRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { revokeSession } from "../../../../queries/identity/sessions";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Revoke a session",
    operationId: "logout",
    responses: {
      200: { description: "Session revoked" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, logoutRequestSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, input.tenant_id, tx => revokeSession(tx, input.session_id, input.tenant_id));

  return { ok: true };
});
