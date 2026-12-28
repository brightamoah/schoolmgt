import { invoiceMailResponseSchema, invoiceMailWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { prepareInvoiceMail } from "../../../../../utils/invoiceMail";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Invoices to email, with the guardians who should get them",
    description: "Only reads: the portal hands the emails to the queue.",
    operationId: "prepareInvoiceMail",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, invoiceMailWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx => prepareInvoiceMail(tx, input));
  return invoiceMailResponseSchema.parse({ data });
});
