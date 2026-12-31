import { feeStructureResponseSchema, idParamsSchema, saveFeeStructureRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Update a fee structure",
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveFeeStructureRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "PUT",
      path: `fees/${encodeId(id)}`,
      body: {
        ...input,
        ...context,
      },
    },
    payload => feeStructureResponseSchema.parse(payload),
  );
});
