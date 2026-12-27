import { resetPasswordWithTenantRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { hashOpaqueToken, hashPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { activateMembership } from "../../../../queries/identity/memberships";
import { revokeAllUserSessions } from "../../../../queries/identity/sessions";
import { consumeAuthToken, invalidateAuthTokens } from "../../../../queries/identity/tokens";
import {
  activateInvitedUser,
  findUserById,
  markEmailVerified,
  updatePasswordHash,
} from "../../../../queries/identity/users";
import { recordAudit } from "../../../../utils/audit";
import { getDatabase } from "../../../../utils/db";
import { sendAuthMail } from "../../../../utils/notify";
import { forgetWrongPasswords } from "../../../../utils/signInPause";
import { requireOpenTenant } from "../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Set a password with an emailed token",
    description:
      "Consumes the token, sets the password, signs out every session of the user in every tenant "
      + "and, for an account that was still unverified, completes the signup.",
    operationId: "resetPassword",
    responses: {
      200: { description: "Password changed" },
      400: { description: "Invalid or expired reset link" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, resetPasswordWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const tokenHash = await hashOpaqueToken(input.token);
  const passwordHash = await hashPassword(input.password);

  const user = await withTenant(db, tenant.id, async (tx) => {
    const token = await consumeAuthToken(tx, {
      tokenHash,
      purpose: "password_reset",
      tenantId: tenant.id,
    });
    if (!token) return null;

    // The token proves inbox ownership: act on the user's rows in every tenant from here on.
    await setUserContext(tx, token.userId);

    const owner = await findUserById(tx, token.userId);
    if (!owner) return null;

    await updatePasswordHash(tx, owner.id, passwordHash);
    await markEmailVerified(tx, owner.id);
    await activateInvitedUser(tx, owner.id);
    await activateMembership(tx, owner.id, tenant.id);
    await invalidateAuthTokens(tx, owner.id, "password_reset");
    await revokeAllUserSessions(tx, owner.id);
    await recordAudit(event, tx, { tenantId: tenant.id, action: "auth_reset_password_post", actor: owner });
    return owner;
  });

  if (!user) {
    throw new HTTPError({
      status: 400,
      statusText: "RESET_INVALID",
      message: "This password reset link is invalid or has expired.",
    });
  }

  await forgetWrongPasswords(db, user.email);

  sendAuthMail(event, {
    tenantId: tenant.id,
    to: user.email,
    template: "password_changed",
    data: { name: user.name, tenant_name: tenant.name },
  });

  return { ok: true };
});
