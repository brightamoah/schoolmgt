import { paymentResponseSchema, recordPaymentRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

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
