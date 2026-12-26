import { feeStructureListQuerySchema, feeStructureListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, feeStructureListQuerySchema.parse);
  const { tenantId } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: "fees",
      query,
    },
    payload => feeStructureListResponseSchema.parse(payload),
  );
});
