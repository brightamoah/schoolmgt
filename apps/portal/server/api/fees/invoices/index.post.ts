import { createInvoiceRequestSchema, invoiceDetailResponseSchema } from "@athena/contracts";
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

  return billingRequest(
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
    payload => invoiceDetailResponseSchema.parse(payload),
  );
});
