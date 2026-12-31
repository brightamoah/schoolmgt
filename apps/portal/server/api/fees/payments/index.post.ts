import { paymentResponseSchema, recordPaymentRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Record a payment",
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, recordPaymentRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.collect", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "payments",
      body: {
        ...input,
        ...context,
      },
    },
    payload => paymentResponseSchema.parse(payload),
  );
});
