import { recordPaymentRequestSchema, savedPaymentResponseSchema } from "@athena/contracts";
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
  assertOwnChange(input.change, context.actor_user_id);

  const { data, repeated } = await billingRequest(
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
    payload => savedPaymentResponseSchema.parse(payload),
  );
  if (repeated) {
    markRepeated(event);
  }
  // The payer holds a receipt with another number: somebody has to know.
  else if (input.receipt_number && input.receipt_number !== data.receipt_number) {
    setToast(event, "renumbered", {
      params: { number: data.receipt_number },
    });
  }
  return { data };
});
