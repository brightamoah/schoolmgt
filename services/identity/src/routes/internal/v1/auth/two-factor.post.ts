import { verifySignInWithTenantRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { hashOpaqueToken } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { consumeAuthToken, countFailedCodes, useChallengeAttempt } from "../../../../queries/identity/tokens";
import { findUserById } from "../../../../queries/identity/users";
import { recordAudit } from "../../../../utils/audit";
import { getDatabase } from "../../../../utils/db";
import { openSession } from "../../../../utils/signIn";
import { requireOpenTenant } from "../../../../utils/tenantAccess";
import { spendSignInCode, twoFactorErrors } from "../../../../utils/twoFactor";

const MAX_ATTEMPTS_PER_CHALLENGE = 5;
const MAX_ATTEMPTS_PER_HOUR = 15;

defineRouteMeta({
  openAPI: {
    tags: ["auth"],
    summary: "Finish signing in with a code",
    operationId: "verifySignIn",
    responses: {
      200: { description: "Authenticated" },
      400: { description: "CODE_INVALID" },
      401: { description: "CHALLENGE_INVALID" },
      429: { description: "TOO_MANY_CODES" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, verifySignInWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenant = await requireOpenTenant(db, input.tenant_id);
  const tokenHash = await hashOpaqueToken(input.challenge);

  // Failures are returned, not thrown: throwing would roll back the counted attempt.
  const result = await withTenant(db, tenant.id, async (tx) => {
    const challenge = await useChallengeAttempt(tx, {
      tokenHash,
      tenantId: tenant.id,
      limit: MAX_ATTEMPTS_PER_CHALLENGE,
    });
    if (!challenge) return { error: "challenge" as const };
    await setUserContext(tx, challenge.userId);

    const user = await findUserById(tx, challenge.userId);
    if (!user || user.status !== "active") return { error: "challenge" as const };

    const failed = await countFailedCodes(tx, user.id, new Date(Date.now() - 60 * 60 * 1000));
    if (failed > MAX_ATTEMPTS_PER_HOUR) return { error: "throttled" as const };

    if (!await spendSignInCode(tx, user.id, input.code)) {
      await recordAudit(event, tx, { tenantId: tenant.id, action: "auth_second_step_failed", actor: user });
      return { error: "code" as const };
    }
    await consumeAuthToken(tx, { tokenHash, purpose: "sign_in_challenge", tenantId: tenant.id });
    return { login: await openSession(event, tx, tenant.id, user) };
  });

  if (result.error === "code") throw twoFactorErrors.invalidCode();
  if (result.error === "throttled") {
    throw new HTTPError({
      status: 429,
      statusText: "TOO_MANY_CODES",
      message: "Too many wrong codes. Wait an hour, or use the account from a device that is signed in.",
    });
  }
  if (result.error === "challenge") {
    throw new HTTPError({
      status: 401,
      statusText: "CHALLENGE_INVALID",
      message: "This sign-in has expired. Enter your password again.",
    });
  }
  return result.login;
});
