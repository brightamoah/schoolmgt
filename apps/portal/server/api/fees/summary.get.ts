import { billingSummaryQuerySchema, billingSummaryResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Get fees summary totals",
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, billingSummaryQuerySchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "summary",
      query: { ...query, currency: context.currency, today: context.today },
    },
    payload => billingSummaryResponseSchema.parse(payload),
  );
});
