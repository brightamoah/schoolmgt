import { confirmTwoFactorWithSessionRequestSchema, recoveryCodesResponseSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { confirmTwoFactor } from "../../../../../queries/identity/twoFactor";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { issueRecoveryCodes, spendSignInCode, twoFactorErrors } from "../../../../../utils/twoFactor";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Turn two-step sign-in on",
    operationId: "confirmTwoFactor",
    responses: {
      200: { description: "Success" },
      400: { description: "CODE_INVALID" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, confirmTwoFactorWithSessionRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    await setUserContext(tx, user.id);
    if (!await spendSignInCode(tx, user.id, input.code, { confirmed: false })) throw twoFactorErrors.invalidCode();
    await confirmTwoFactor(tx, user.id);
    return { recovery_codes: await issueRecoveryCodes(tx, user.id) };
  });
  return recoveryCodesResponseSchema.parse({ data });
});
