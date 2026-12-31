import { feeStructureListQuerySchema, feeStructureListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "List fee structures",
  },
});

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
