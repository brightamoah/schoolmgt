import { invoiceDesignQuerySchema, invoiceDesignResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, invoiceDesignQuerySchema.parse);
  const { tenantId } = await requireBilling(event, "finance.manage", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    { method: "GET", path: "invoice-design", query },
    payload => invoiceDesignResponseSchema.parse(payload),
  );
});
