import { feeStructureResponseSchema, saveFeeStructureRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Create a fee structure",
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveFeeStructureRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "fees",
      body: {
        ...input,
        ...context,
      },
    },
    payload => feeStructureResponseSchema.parse(payload),
  );
});
