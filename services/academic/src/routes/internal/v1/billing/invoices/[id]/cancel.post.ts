import { cancelInvoiceWithContextRequestSchema, idParamsSchema, invoiceDetailResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { cancelInvoice, loadInvoice } from "../../../../../../utils/billing";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Cancel an invoice; its payments become credit",
    operationId: "cancelInvoice",
    responses: {
      200: { description: "Success" },
      404: { description: "INVOICE_NOT_FOUND" },
      409: { description: "INVOICE_CANCELLED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, cancelInvoiceWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, async (tx) => {
    await cancelInvoice(tx, id, input);
    return loadInvoice(tx, input.tenant_id, id, input.today);
  });
  return invoiceDetailResponseSchema.parse({ data });
});
