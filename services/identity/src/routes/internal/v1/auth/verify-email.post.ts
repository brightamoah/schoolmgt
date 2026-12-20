import { verifyEmailWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { hashOpaqueToken } from "@athena/platform";
import { createError, defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { activateMembership } from "../../../../queries/identity/memberships";
import { consumeAuthToken, invalidateAuthTokens } from "../../../../queries/identity/tokens";
import { activateInvitedUser, markEmailVerified } from "../../../../queries/identity/users";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Verify an email address",
    operationId: "verifyEmail",
    responses: {
      200: { description: "Email verified" },
      400: { description: "Invalid or expired verification link" },
    },
  },
});

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, verifyEmailWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tokenHash = await hashOpaqueToken(input.token);

  const verified = await withTenant(db, input.tenant_id, async (tx) => {
    const token = await consumeAuthToken(tx, {
      tokenHash,
      purpose: "email_verification",
      tenantId: input.tenant_id,
    });
    if (!token) return false;

    await markEmailVerified(tx, token.userId);
    await activateInvitedUser(tx, token.userId);
    await activateMembership(tx, token.userId, token.tenantId);
    await invalidateAuthTokens(tx, token.userId, "email_verification");
    return true;
  });

  if (!verified) {
    throw createError({
      statusCode: 400,
      statusMessage: "VERIFICATION_INVALID",
      message: "This verification link is invalid or has expired.",
    });
  }

  return { ok: true };
});
