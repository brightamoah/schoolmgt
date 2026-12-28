import { linkGuardianAccountsRequestSchema, okResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { setFamilyAccount } from "../../../../../queries/student/family";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Link many guardians to the accounts they have",
    operationId: "linkGuardianAccounts",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, linkGuardianAccountsRequestSchema.parse);
  await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    for (const item of input.items) {
      // Linked by somebody else in the meantime: nothing left to do.
      await setFamilyAccount(tx, input.tenant_id, "guardian", item.subject_id, item.user_id);
    }
  });
  return okResponseSchema.parse({ ok: true });
});
