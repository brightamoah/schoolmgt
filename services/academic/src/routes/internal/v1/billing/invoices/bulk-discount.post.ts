import { bulkDiscountInvoicesWithContextRequestSchema, bulkInvoiceChangeResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { discountInvoices } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Give many invoices a discount",
    operationId: "discountInvoices",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, bulkDiscountInvoicesWithContextRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx => discountInvoices(tx, input));
  return bulkInvoiceChangeResponseSchema.parse({ data });
});
