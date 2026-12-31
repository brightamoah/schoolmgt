import { feesOfflineQuerySchema, feesPackPageResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Download balances for offline use",
  },
});

/** What a device keeps to receive payments without internet. */
export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, feesOfflineQuerySchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.collect", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "offline",
      query: { ...query, currency: context.currency },
    },
    payload => feesPackPageResponseSchema.parse(payload),
  );
});
