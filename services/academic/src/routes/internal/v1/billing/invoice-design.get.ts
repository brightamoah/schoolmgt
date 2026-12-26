import { invoiceDesignResponseSchema, invoiceDesignWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { loadInvoiceDesign } from "../../../../utils/invoiceDocuments";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Invoice design of one institution",
    description: "The default design when none is saved.",
    operationId: "getInvoiceDesign",
    responses: {
      200: { description: "Design" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, invoiceDesignWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadInvoiceDesign(tx, query.tenant_id, query.institution_id));
  return invoiceDesignResponseSchema.parse({ data });
});
