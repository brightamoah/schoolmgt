import { invoiceDesignResponseSchema, saveInvoiceDesignRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Update invoice layout settings",
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveInvoiceDesignRequestSchema.parse);
  const { tenantId } = await requireBilling(event, "finance.manage", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    { method: "PUT", path: "invoice-design", body: input },
    payload => invoiceDesignResponseSchema.parse(payload),
  );
});
