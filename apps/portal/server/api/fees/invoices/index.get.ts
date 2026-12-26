import { invoiceListQuerySchema, invoiceListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, invoiceListQuerySchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "invoices",
      query: { ...query, today: context.today },
    },
    payload => invoiceListResponseSchema.parse(payload),
  );
});
