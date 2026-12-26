import { discountInvoiceRequestSchema, idParamsSchema, invoiceDetailResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, discountInvoiceRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: `invoices/${encodeId(id)}/discount`,
      body: {
        ...input,
        ...context,
      },
    },
    payload => invoiceDetailResponseSchema.parse(payload),
  );
});
