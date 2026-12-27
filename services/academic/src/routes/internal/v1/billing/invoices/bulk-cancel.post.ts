import { bulkCancelInvoicesWithContextRequestSchema, bulkInvoiceChangeResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { cancelInvoices } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Cancel many invoices",
    operationId: "cancelInvoices",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, bulkCancelInvoicesWithContextRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx => cancelInvoices(tx, input));
  return bulkInvoiceChangeResponseSchema.parse({ data });
});
