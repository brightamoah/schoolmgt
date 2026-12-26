import { startTwoFactorResponseSchema, startTwoFactorWithSessionRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { verifyPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { saveTwoFactorSecret } from "../../../../../queries/identity/twoFactor";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { createTotpSecret, totpUri } from "../../../../../utils/totp";
import { encryptTotpSecret, twoFactorErrors } from "../../../../../utils/twoFactor";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Create a secret for an authenticator app",
    operationId: "startTwoFactor",
    responses: {
      200: { description: "Success" },
      400: { description: "CURRENT_PASSWORD_INVALID" },
      409: { description: "TWO_FACTOR_ON" },
      503: { description: "TWO_FACTOR_UNAVAILABLE" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, startTwoFactorWithSessionRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    await setUserContext(tx, user.id);
    if (!await verifyPassword(user.passwordHash, input.current_password)) throw twoFactorErrors.wrongPassword();

    const secret = createTotpSecret();
    const saved = await saveTwoFactorSecret(tx, user.id, await encryptTotpSecret(user.id, secret));
    if (!saved) throw twoFactorErrors.alreadyOn();
    return {
      secret,
      uri: totpUri(secret, user.email, input.issuer),
    };
  });
  return startTwoFactorResponseSchema.parse({ data });
});
