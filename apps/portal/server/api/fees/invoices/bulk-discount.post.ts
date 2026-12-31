import { bulkDiscountInvoicesRequestSchema, bulkInvoiceChangeResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Apply a discount to multiple invoices",
  },
});

/** Gives the chosen invoices a discount. Those it cannot apply to are counted, not refused. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, bulkDiscountInvoicesRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  const result = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "invoices/bulk-discount",
      body: {
        ...input,
        ...context,
      },
    },
    payload => bulkInvoiceChangeResponseSchema.parse(payload),
  );
  setToast(event, "", {
    params: result.data,
  });
  return result;
});
