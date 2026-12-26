import { accountSessionQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listActiveUserSessions } from "../../../../../queries/identity/sessions";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Active sessions of the signed-in user in this tenant",
    operationId: "listAccountSessions",
    responses: {
      200: { description: "Sessions" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const db = getDatabase(event);

  const sessions = await withTenant(db, query.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    return listActiveUserSessions(tx, user.id, query.tenant_id);
  });

  return {
    data: sessions.map(session => ({
      id: session.id,
      current: session.id === query.session_id,
      ip: session.ip,
      user_agent: session.userAgent,
      created_at: session.createdAt.toISOString(),
      last_seen_at: session.lastSeenAt.toISOString(),
      expires_at: session.expiresAt.toISOString(),
    })),
  };
});
