import { loginWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { uuidv7 } from "@athena/domain-kit";
import {
  hashPassword,
  passwordNeedsRehash,
  verifyPassword,
  verifyPasswordAgainstDummy,
} from "@athena/platform";
import { createError, defineEventHandler, readValidatedBody } from "h3";
import { defineRouteMeta } from "nitropack/runtime";
import { findActiveMembership } from "../../../../queries/identity/memberships";
import { createSession } from "../../../../queries/identity/sessions";
import { findUserByEmail, markUserLoggedIn } from "../../../../queries/identity/users";
import { getDatabase } from "../../../../utils/db";
import { getClientContext } from "../../../../utils/requestContext";
import { requireOpenTenant } from "../../../../utils/tenantAccess";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Authenticate a user for a tenant",
    description: "Verifies self-hosted credentials and creates a server-side session record.",
    operationId: "login",
    responses: {
      200: { description: "Authenticated" },
      401: { description: "Invalid credentials" },
      403: { description: "Email not verified, account unavailable or no access to this tenant" },
    },
  },
});

function invalidCredentials() {
  return createError({
    statusCode: 401,
    statusMessage: "INVALID_CREDENTIALS",
    message: "Invalid email or password.",
  });
}

export default defineEventHandler(async (event) => {
  const input = await readValidatedBody(event, loginWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);

  const user = await findUserByEmail(db, input.email);
  // Unknown emails burn the same PBKDF2 work so timing does not reveal which accounts exist.
  const passwordValid = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyPasswordAgainstDummy(input.password);

  if (!user || !passwordValid) throw invalidCredentials();

  // Only reachable with the correct password, so these messages do not enumerate accounts.
  if (!user.emailVerifiedAt) {
    throw createError({
      statusCode: 403,
      statusMessage: "EMAIL_NOT_VERIFIED",
      message: "Verify your email address before signing in. You can request a new link.",
    });
  }

  if (user.status !== "active") {
    throw createError({
      statusCode: 403,
      statusMessage: "ACCOUNT_UNAVAILABLE",
      message: "This account is not active. Contact your institution administrator.",
    });
  }

  const rehashed = passwordNeedsRehash(user.passwordHash)
    ? await hashPassword(input.password)
    : undefined;
  const sessionId = uuidv7();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const client = getClientContext(event);

  const membership = await withTenant(db, tenant.id, async (tx) => {
    const active = await findActiveMembership(tx, user.id, tenant.id);
    if (!active) return null;

    await createSession(tx, {
      id: sessionId,
      tenantId: tenant.id,
      userId: user.id,
      expiresAt,
      ip: client.ip,
      userAgent: client.userAgent,
    });
    await markUserLoggedIn(tx, user.id, rehashed);
    return active;
  });

  if (!membership) {
    throw createError({
      statusCode: 403,
      statusMessage: "TENANT_ACCESS_DENIED",
      message: "You do not have access to this institution.",
    });
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: membership.role,
      tenant_id: tenant.id,
    },
    session_id: sessionId,
    expires_at: expiresAt.toISOString(),
  };
});
