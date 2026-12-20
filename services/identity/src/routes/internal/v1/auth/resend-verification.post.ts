import { resendVerificationWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { findMembership } from "../../../../queries/identity/memberships";
import { findUserByEmail } from "../../../../queries/identity/users";
import {
  issueAuthToken,
  isTokenIssueThrottled,
  VERIFICATION_TTL_MS,
} from "../../../../utils/authTokens";
import { getDatabase } from "../../../../utils/db";
import { buildAuthLink, sendAuthMail } from "../../../../utils/notify";
import { requireOpenTenant, requireTenantOrigin } from "../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Resend an email verification link",
    description:
      "Always returns success so callers cannot probe which email addresses have accounts. "
      + "At most three links per user every 15 minutes.",
    operationId: "resendVerification",
    responses: {
      200: { description: "Request accepted" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, resendVerificationWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const origin = await requireTenantOrigin(db, tenant.id, input.app_url);
  const user = await findUserByEmail(db, input.email);

  if (!user || user.emailVerifiedAt || user.status !== "invited") return { ok: true };

  const token = await withTenant(db, tenant.id, async (tx) => {
    if (!(await findMembership(tx, user.id, tenant.id))) return null;
    if (await isTokenIssueThrottled(tx, user.id, "email_verification")) return null;

    return issueAuthToken(tx, {
      tenantId: tenant.id,
      userId: user.id,
      purpose: "email_verification",
      ttlMs: VERIFICATION_TTL_MS,
    });
  });

  if (token) {
    await sendAuthMail(event, {
      tenantId: tenant.id,
      to: user.email,
      template: "verify_email",
      data: {
        name: user.name,
        tenant_name: tenant.name,
        action_url: buildAuthLink(origin, "/auth/verify-email", token),
        expires_in: "24 hours",
      },
    });
  }

  return { ok: true };
});
