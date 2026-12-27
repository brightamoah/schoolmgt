import { loginWithTenantRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import {
  hashPassword,
  passwordNeedsRehash,
  verifyPassword,
  verifyPasswordAgainstDummy,
} from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findActiveMembership } from "../../../../queries/identity/memberships";
import { findTwoFactor } from "../../../../queries/identity/twoFactor";
import { findUserByEmail } from "../../../../queries/identity/users";
import { recordRefusal } from "../../../../utils/audit";
import { issueSignInChallenge } from "../../../../utils/authTokens";
import { getDatabase } from "../../../../utils/db";
import { openSession, tenantAccessDenied } from "../../../../utils/signIn";
import {
  countWrongPassword,
  forgetWrongPasswords,
  requireSignInAllowed,
  signInPaused,
} from "../../../../utils/signInPause";
import { requireOpenTenant } from "../../../../utils/tenantAccess";

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Authenticate a user for a tenant",
    description: "Verifies self-hosted credentials and creates a server-side session record, or asks for the second step.",
    operationId: "login",
    responses: {
      200: { description: "Authenticated" },
      401: { description: "Invalid credentials" },
      429: { description: "SIGN_IN_PAUSED: too many wrong passwords for this address" },
      403: { description: "Email not verified, account unavailable or no access to this tenant" },
    },
  },
});

function invalidCredentials() {
  return new HTTPError({
    status: 401,
    statusText: "INVALID_CREDENTIALS",
    message: "Invalid email or password.",
  });
}

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, loginWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);

  await requireSignInAllowed(db, input.email);

  const user = await findUserByEmail(db, input.email);
  // Unknown emails burn the same PBKDF2 work so timing does not reveal which accounts exist.
  const passwordValid = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyPasswordAgainstDummy(input.password);

  if (!user || !passwordValid) {
    const pausedUntil = await countWrongPassword(db, input.email);
    await recordRefusal(event, db, {
      tenantId: tenant.id,
      action: pausedUntil
        ? "auth_login_paused"
        : "auth_login_failed",
      subjectLabel: input.email,
    });
    throw pausedUntil
      ? signInPaused(pausedUntil)
      : invalidCredentials();
  }
  await forgetWrongPasswords(db, input.email);

  // Only reachable with the correct password, so these messages do not enumerate accounts.
  if (!user.emailVerifiedAt) {
    throw new HTTPError({
      status: 403,
      statusText: "EMAIL_NOT_VERIFIED",
      message: "Verify your email address before signing in. You can request a new link.",
    });
  }

  if (user.status !== "active") {
    throw new HTTPError({
      status: 403,
      statusText: "ACCOUNT_UNAVAILABLE",
      message: "This account is not active. Contact your institution administrator.",
    });
  }

  const rehashed = passwordNeedsRehash(user.passwordHash)
    ? await hashPassword(input.password)
    : undefined;

  return withTenant(db, tenant.id, async (tx) => {
    if (!await findActiveMembership(tx, user.id, tenant.id)) throw tenantAccessDenied();

    await setUserContext(tx, user.id);
    const twoFactor = await findTwoFactor(tx, user.id);
    if (twoFactor?.confirmedAt) {
      return {
        two_factor_required: true as const,
        challenge: await issueSignInChallenge(tx, tenant.id, user.id),
      };
    }
    return openSession(event, tx, tenant.id, user, rehashed);
  });
});
