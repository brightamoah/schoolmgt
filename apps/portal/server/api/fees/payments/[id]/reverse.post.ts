import { idParamsSchema, paymentResponseSchema, reversePaymentRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Reverse a payment",
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, reversePaymentRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: `payments/${encodeId(id)}/reverse`,
      body: {
        ...input,
        ...context,
      },
    },
    payload => paymentResponseSchema.parse(payload),
  );
});
