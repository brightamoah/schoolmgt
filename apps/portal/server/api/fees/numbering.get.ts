import { numberingQuerySchema, numberingResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, numberingQuerySchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "numbering",
      query: { ...query, today: context.today },
    },
    payload => numberingResponseSchema.parse(payload),
  );
});
