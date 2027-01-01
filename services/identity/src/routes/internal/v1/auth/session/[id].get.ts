import { sessionCheckQuerySchema, sessionParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findActiveSession, isSessionOwnerBlocked, touchSession } from "../../../../../queries/identity/sessions";
import { memberPermissions, permissionsBySchool } from "../../../../../utils/access";
import { getDatabase } from "../../../../../utils/db";
import { schoolScopeOf } from "../../../../../utils/schools";
import { twoFactorSetupRequired } from "../../../../../utils/twoFactorPolicy";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Check whether a session is still valid",
    description:
      "Used by the portal to re-validate its sealed cookie: the session must be unexpired and "
      + "unrevoked, the user active and the membership in this tenant active. Returns the live role and permissions.",
    operationId: "getSession",
    responses: {
      200: { description: "Session state" },
      404: { description: "SESSION_INVALID (not found, expired or revoked) or ACCOUNT_BLOCKED" },
    },
  },
});

export default defineHandler(async (event) => {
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
    return {
      ...found,
      role: membership.role,
      permissions: memberPermissions(membership),
      schools: schoolScopeOf(membership),
      schoolPermissions: permissionsBySchool(membership),
      twoFactorSetupRequired: await twoFactorSetupRequired(tx, tenantId, found.userId, membership),
    };
  });

  if (!session) {
    // Devices of somebody who was blocked remove what they kept.
    if (await withTenant(db, tenantId, tx => isSessionOwnerBlocked(tx, id, tenantId))) {
      throw new HTTPError({
        status: 404,
        statusText: "ACCOUNT_BLOCKED",
        message: "This account can no longer be used here.",
      });
    }
    throw new HTTPError({
      status: 404,
      statusText: "SESSION_INVALID",
      message: "Session is expired, revoked or no longer authorised.",
    });
  }

  return {
    data: {
      id: session.id,
      tenant_id: session.tenantId,
      user_id: session.userId,
      role: session.role,
      permissions: session.permissions,
      institution_ids: session.schools,
      school_permissions: session.schoolPermissions,
      two_factor_setup_required: session.twoFactorSetupRequired,
      expires_at: session.expiresAt.toISOString(),
    },
  };
});
