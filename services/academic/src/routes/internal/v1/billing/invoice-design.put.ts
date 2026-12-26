import { invoiceDesignResponseSchema, saveInvoiceDesignWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { upsertInvoiceDesign } from "../../../../queries/billing/designs";
import { getDatabase } from "../../../../utils/db";
import { designValues, toInvoiceDesign } from "../../../../utils/invoiceDocuments";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Save the invoice design",
    operationId: "saveInvoiceDesign",
    responses: {
      200: { description: "Saved design" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveInvoiceDesignWithTenantRequestSchema.parse);
  const row = await withTenant(getDatabase(event), input.tenant_id, tx =>
    upsertInvoiceDesign(tx, input.tenant_id, input.institution_id, designValues(input)));
  return invoiceDesignResponseSchema.parse({
    data: toInvoiceDesign(row),
  });
});
