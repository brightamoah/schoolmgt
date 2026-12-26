import { invoiceExportResponseSchema, invoiceExportWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { loadInvoiceExport } from "../../../../../utils/invoiceDocuments";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Full invoices with the design to print them",
    operationId: "exportInvoices",
    responses: {
      200: { description: "Invoices and design" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, invoiceExportWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx => loadInvoiceExport(tx, query));
  return invoiceExportResponseSchema.parse({ data });
});
