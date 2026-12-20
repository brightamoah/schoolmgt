import { forgotPasswordWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { findActiveMembership } from "../../../../queries/identity/memberships";
import { findUserByEmail } from "../../../../queries/identity/users";
import { issueAuthToken, isTokenIssueThrottled, RESET_TTL_MS } from "../../../../utils/authTokens";
import { getDatabase } from "../../../../utils/db";
import { buildAuthLink, sendAuthMail } from "../../../../utils/notify";
import { requireOpenTenant, requireTenantOrigin } from "../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Request a password reset link",
    description:
      "Always returns success so callers cannot probe which email addresses have accounts. "
      + "At most three links per user every 15 minutes.",
    operationId: "forgotPassword",
    responses: {
      200: { description: "Request accepted" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, forgotPasswordWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const origin = await requireTenantOrigin(db, tenant.id, input.app_url);
  const user = await findUserByEmail(db, input.email);

  if (!user || user.status !== "active" || !user.emailVerifiedAt) return { ok: true };

  const token = await withTenant(db, tenant.id, async (tx) => {
    if (!(await findActiveMembership(tx, user.id, tenant.id))) return null;
    if (await isTokenIssueThrottled(tx, user.id, "password_reset")) return null;

    return issueAuthToken(tx, {
      tenantId: tenant.id,
      userId: user.id,
      purpose: "password_reset",
      ttlMs: RESET_TTL_MS,
    });
  });

  if (token) {
    await sendAuthMail(event, {
      tenantId: tenant.id,
      to: user.email,
      template: "reset_password",
      data: {
        name: user.name,
        tenant_name: tenant.name,
        action_url: buildAuthLink(origin, "/auth/reset-password", token),
        expires_in: "1 hour",
      },
    });
  }

  return { ok: true };
});
