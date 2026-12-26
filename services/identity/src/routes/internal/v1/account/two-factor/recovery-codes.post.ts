import { recoveryCodesResponseSchema, secureTwoFactorWithSessionRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { verifyPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { issueRecoveryCodes, spendSignInCode, twoFactorErrors } from "../../../../../utils/twoFactor";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Replace the recovery codes",
    operationId: "replaceRecoveryCodes",
    responses: {
      200: { description: "Success" },
      400: { description: "CURRENT_PASSWORD_INVALID or CODE_INVALID" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, secureTwoFactorWithSessionRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    await setUserContext(tx, user.id);
    if (!await verifyPassword(user.passwordHash, input.current_password)) throw twoFactorErrors.wrongPassword();
    if (!await spendSignInCode(tx, user.id, input.code)) throw twoFactorErrors.invalidCode();
    return { recovery_codes: await issueRecoveryCodes(tx, user.id) };
  });
  return recoveryCodesResponseSchema.parse({ data });
});
