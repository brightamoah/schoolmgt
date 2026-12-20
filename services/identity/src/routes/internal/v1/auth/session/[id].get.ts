import { sessionCheckQuerySchema, sessionParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { createError, defineEventHandler, getValidatedQuery, getValidatedRouterParams } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { findActiveSession, touchSession } from "../../../../../queries/identity/sessions";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Check whether a session is still valid",
    description:
      "Used by the portal to re-validate its sealed cookie: the session must be unexpired and "
      + "unrevoked, the user active and the membership in this tenant active. Returns the live role.",
    operationId: "getSession",
    responses: {
      200: { description: "Session state" },
      404: { description: "Session not found, expired, revoked or no longer authorised" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, sessionParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, sessionCheckQuerySchema.parse);
  const db = getDatabase(event);

  const session = await withTenant(db, tenantId, async (tx) => {
    const found = await findActiveSession(tx, id, tenantId);
    const membership = found?.user?.memberships[0];

    if (!found || found.user?.status !== "active" || membership?.status !== "active") {
      return null;
    }

    await touchSession(tx, found.id);
    return { ...found, role: membership.role };
  });

  if (!session) {
    throw createError({
      statusCode: 404,
      statusMessage: "SESSION_INVALID",
      message: "Session is expired, revoked or no longer authorised.",
    });
  }

  return {
    data: {
      id: session.id,
      tenant_id: session.tenantId,
      user_id: session.userId,
      role: session.role,
      expires_at: session.expiresAt.toISOString(),
    },
  };
});
