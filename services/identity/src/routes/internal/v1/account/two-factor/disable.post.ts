import { okResponseSchema, secureTwoFactorWithSessionRequestSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { verifyPassword } from "@athena/platform";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { deleteTwoFactor } from "../../../../../queries/identity/twoFactor";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { spendSignInCode, twoFactorErrors } from "../../../../../utils/twoFactor";
import { memberNeedsTwoFactor } from "../../../../../utils/twoFactorPolicy";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Turn two-step sign-in off",
    operationId: "disableTwoFactor",
    responses: {
      200: { description: "Success" },
      400: { description: "CURRENT_PASSWORD_INVALID or CODE_INVALID" },
      409: { description: "TWO_FACTOR_REQUIRED: the school requires it" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, secureTwoFactorWithSessionRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const { user, membership } = await requireSessionUser(tx, input.session_id, input.tenant_id);
    if (await memberNeedsTwoFactor(tx, input.tenant_id, membership)) throw twoFactorErrors.required();
    await setUserContext(tx, user.id);
    if (!await verifyPassword(user.passwordHash, input.current_password)) throw twoFactorErrors.wrongPassword();
    if (!await spendSignInCode(tx, user.id, input.code)) throw twoFactorErrors.invalidCode();
    await deleteTwoFactor(tx, user.id);
  });
  return okResponseSchema.parse({ ok: true });
});
