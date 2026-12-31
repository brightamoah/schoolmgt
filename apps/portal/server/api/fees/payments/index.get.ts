import { paymentListQuerySchema, paymentListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "List payments",
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, paymentListQuerySchema.parse);
  const { tenantId } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "payments",
      query: {
        ...query,
        ids: query.ids?.join(","),
      },
    },
    payload => paymentListResponseSchema.parse(payload),
  );
});
