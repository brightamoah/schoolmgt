import { discountInvoiceWithContextRequestSchema, idParamsSchema, invoiceDetailResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { discountInvoice, loadInvoice } from "../../../../../../utils/billing";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Take a discount off an invoice",
    operationId: "discountInvoice",
    responses: {
      200: { description: "Success" },
      404: { description: "INVOICE_NOT_FOUND" },
      409: { description: "INVOICE_CANCELLED" },
      422: { description: "DISCOUNT_TOO_LARGE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, discountInvoiceWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, async (tx) => {
    await discountInvoice(tx, id, input);
    return loadInvoice(tx, input.tenant_id, id, input.today);
  });
  return invoiceDetailResponseSchema.parse({ data });
});
