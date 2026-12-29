import { numberingResponseSchema, numberingWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadNumbering } from "../../../../utils/billingNumbers";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "How a school numbers its admissions, applications, staff IDs, invoices and receipts",
    operationId: "getNumbering",
    responses: {
      200: { description: "Formats and next numbers" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, numberingWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx => loadNumbering(tx, query));
  return numberingResponseSchema.parse({ data });
});
