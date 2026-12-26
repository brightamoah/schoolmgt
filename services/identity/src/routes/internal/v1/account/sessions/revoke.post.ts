import { revokeSessionWithSessionRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { revokeUserSession } from "../../../../../queries/identity/sessions";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Sign out one of the signed-in user's other sessions",
    operationId: "revokeAccountSession",
    responses: {
      200: { description: "Session revoked" },
      400: { description: "The current session cannot be revoked here" },
      401: { description: "Session is invalid" },
      404: { description: "No such active session for this user" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, revokeSessionWithSessionRequestSchema.parse);

  if (input.target_session_id === input.session_id) {
    throw new HTTPError({
      status: 400,
      statusText: "CURRENT_SESSION",
      message: "Use sign out to end the session you are using.",
    });
  }

  const db = getDatabase(event);
  const revoked = await withTenant(db, input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    return revokeUserSession(tx, {
      sessionId: input.target_session_id,
      userId: user.id,
      tenantId: input.tenant_id,
    });
  });

  if (!revoked) {
    throw new HTTPError({
      status: 404,
      statusText: "SESSION_NOT_FOUND",
      message: "That session has already ended.",
    });
  }

  return { ok: true, revoked: 1 };
});
