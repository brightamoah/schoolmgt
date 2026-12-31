import { cancelInvoiceRequestSchema, idParamsSchema, invoiceDetailResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Cancel an invoice",
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, cancelInvoiceRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: `invoices/${encodeId(id)}/cancel`,
      body: {
        ...input,
        ...context,
      },
    },
    payload => invoiceDetailResponseSchema.parse(payload),
  );
});
