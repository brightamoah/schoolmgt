import { createInvoiceRequestSchema, savedInvoiceResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Create an invoice",
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, createInvoiceRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);
  assertOwnChange(input.change, context.actor_user_id);

  const { data, repeated } = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "invoices",
      body: {
        ...input,
        ...context,
      },
    },
    payload => savedInvoiceResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  return { data };
});
