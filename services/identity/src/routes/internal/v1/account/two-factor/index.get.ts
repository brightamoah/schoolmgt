import { accountSessionQuerySchema, twoFactorStatusResponseSchema } from "@athena/contracts";
import { setUserContext, withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countRecoveryCodes, findTwoFactor } from "../../../../../queries/identity/twoFactor";
import { requireSessionUser } from "../../../../../utils/accountSession";
import { getDatabase } from "../../../../../utils/db";
import { isTwoFactorAvailable } from "../../../../../utils/twoFactor";

defineRouteMeta({
  openAPI: {
    tags: ["account"],
    summary: "Whether two-step sign-in is on",
    operationId: "getTwoFactor",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, async (tx) => {
    const { user } = await requireSessionUser(tx, query.session_id, query.tenant_id);
    await setUserContext(tx, user.id);
    const row = await findTwoFactor(tx, user.id);
    const enabled = Boolean(row?.confirmedAt);
    return {
      enabled,
      available: isTwoFactorAvailable(),
      recovery_codes_left: enabled
        ? await countRecoveryCodes(tx, user.id)
        : 0,
    };
  });
  return twoFactorStatusResponseSchema.parse({ data });
});
