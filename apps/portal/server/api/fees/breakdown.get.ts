import { billingBreakdownQuerySchema, billingBreakdownResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Get fee collection breakdown",
  },
});

/** What makes up one part of a chart on the fees overview. */
export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, billingBreakdownQuerySchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "breakdown",
      query: {
        ...query,
        value: String(query.value),
        currency: context.currency,
        today: context.today,
      },
    },
    payload => billingBreakdownResponseSchema.parse(payload),
  );
});
