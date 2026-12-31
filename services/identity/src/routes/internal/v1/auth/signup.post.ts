import { signupWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { uuidv7 } from "@athena/domain-kit";
import { hashPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createInvitedMembership } from "../../../../queries/identity/memberships";
import { listSchoolIds } from "../../../../queries/identity/schools";
import { createUser, findUserByEmail } from "../../../../queries/identity/users";
import {
  issueAuthToken,
  isTokenIssueThrottled,
  RESET_TTL_MS,
  VERIFICATION_TTL_MS,
} from "../../../../utils/authTokens";
import { getDatabase } from "../../../../utils/db";
import { buildAuthLink, sendAuthMail } from "../../../../utils/notify";
import { requireOpenTenant, requireTenantOrigin } from "../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Create a self-service account",
    description:
      "Always answers the same way. New emails get a verification link; unverified accounts get a "
      + "link to set their password; existing accounts get a notice instead of a second account.",
    operationId: "signup",
    responses: {
      200: { description: "Request accepted; an email was sent" },
      403: { description: "Self-signup is disabled for this institution" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, signupWithTenantRequestSchema.parse);
  const db = getDatabase(event);

  const tenant = await requireOpenTenant(db, input.tenant_id);

  if (!tenant.selfSignupEnabled) {
    throw new HTTPError({
      status: 403,
      statusText: "SIGNUP_DISABLED",
      message: "Self-service signup is disabled for this institution.",
    });
  }

  const origin = await requireTenantOrigin(db, tenant.id, input.app_url);
  // Hash before branching so every path costs about the same.
  const passwordHash = await hashPassword(input.password);
  const existing = await findUserByEmail(db, input.email);
  const common = { tenant_name: tenant.name };
  // With several schools the learner record says later which one it is.
  const schools = await withTenant(db, tenant.id, tx => listSchoolIds(tx, tenant.id));
  const onlySchool = schools.length === 1
    ? schools
    : [];

  if (!existing) {
    const token = await withTenant(db, tenant.id, async (tx) => {
      const user = await createUser(tx, {
        id: uuidv7(),
        email: input.email,
        name: input.name,
        passwordHash,
      });
      if (!user) throw new Error("User insert returned no row.");

      await createInvitedMembership(tx, {
        id: uuidv7(),
        tenantId: tenant.id,
        userId: user.id,
        role: input.role,
        institutionIds: onlySchool,
      });

      return issueAuthToken(tx, {
        tenantId: tenant.id,
        userId: user.id,
        purpose: "email_verification",
        ttlMs: VERIFICATION_TTL_MS,
      });
    });

    sendAuthMail(event, {
      tenantId: tenant.id,
      to: input.email,
      template: "verify_email",
      data: {
        ...common,
        name: input.name,
        action_url: buildAuthLink(origin, "/auth/verify-email", token),
        expires_in: "24 hours",
      },
    });
  }
  else if (existing.emailVerifiedAt) {
    // Never create a second account or reveal that one exists; tell the inbox owner instead.
    sendAuthMail(event, {
      tenantId: tenant.id,
      to: existing.email,
      template: "account_exists",
      data: {
        ...common,
        name: existing.name,
        action_url: buildAuthLink(origin, "/auth/login"),
        reset_url: buildAuthLink(origin, "/auth/forgot-password"),
      },
    });
  }
  else {
    // Unverified account: never keep or replace its password from an unauthenticated request
    // (account pre-hijacking). The inbox owner must choose the password through an emailed link.
    const token = await withTenant(db, tenant.id, async (tx) => {
      if (await isTokenIssueThrottled(tx, existing.id, "password_reset")) return null;

      await createInvitedMembership(tx, {
        id: uuidv7(),
        tenantId: tenant.id,
        userId: existing.id,
        role: input.role,
        institutionIds: onlySchool,
      });

      return issueAuthToken(tx, {
        tenantId: tenant.id,
        userId: existing.id,
        purpose: "password_reset",
        ttlMs: RESET_TTL_MS,
      });
    });

    if (token) {
      sendAuthMail(event, {
        tenantId: tenant.id,
        to: existing.email,
        template: "complete_signup",
        data: {
          ...common,
          name: existing.name,
          action_url: buildAuthLink(origin, "/auth/reset-password", token),
          expires_in: "1 hour",
        },
      });
    }
  }

  return { ok: true, verification_required: true };
});
