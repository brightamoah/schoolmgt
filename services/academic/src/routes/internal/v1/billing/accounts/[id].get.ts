import { idParamsSchema, learnerAccountResponseSchema, learnerAccountWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { loadLearnerAccount } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "A learner's invoices, payments and balance",
    operationId: "getLearnerAccount",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, learnerAccountWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx => loadLearnerAccount(tx, query.tenant_id, id, query));
  return learnerAccountResponseSchema.parse({ data });
});
