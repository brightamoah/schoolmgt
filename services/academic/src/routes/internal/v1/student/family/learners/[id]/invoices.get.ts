import { familyInvoiceExportWithTenantQuerySchema, idParamsSchema, invoiceExportResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { getDatabase } from "../../../../../../../utils/db";
import { loadFamilyInvoiceExport } from "../../../../../../../utils/invoiceDocuments";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Invoices of one learner, with the design to print them",
    operationId: "exportFamilyInvoices",
    responses: {
      200: { description: "Invoices and design" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, familyInvoiceExportWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx => loadFamilyInvoiceExport(tx, id, query));
  return invoiceExportResponseSchema.parse({ data });
});
