import { invoiceDesignQuerySchema, invoiceDesignResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, invoiceDesignQuerySchema.parse);
  // Receipts use the same look, so everybody who sees payments may read it.
  const { tenantId } = await requireBilling(event, "finance.view", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    { method: "GET", path: "invoice-design", query },
    payload => invoiceDesignResponseSchema.parse(payload),
  );
});
