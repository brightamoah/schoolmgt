import { idParamsSchema, learnerAccountQuerySchema, learnerAccountResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Get learner fee account",
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, learnerAccountQuerySchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: `accounts/${encodeId(id)}`,
      query: { ...query, currency: context.currency, today: context.today },
    },
    payload => learnerAccountResponseSchema.parse(payload),
  );
});
