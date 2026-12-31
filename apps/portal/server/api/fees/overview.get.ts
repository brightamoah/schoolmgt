import { billingOverviewResponseSchema, billingSummaryQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Get fees overview",
  },
});

/** The whole fees overview in one request. */
export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, billingSummaryQuerySchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "overview",
      query: { ...query, currency: context.currency, today: context.today },
    },
    payload => billingOverviewResponseSchema.parse(payload),
  );
});
