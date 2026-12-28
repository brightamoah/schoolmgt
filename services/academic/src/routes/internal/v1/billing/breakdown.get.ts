import { billingBreakdownResponseSchema, billingBreakdownWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadBillingBreakdown } from "../../../../utils/billingBreakdown";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "The invoices or payments behind one part of a chart",
    operationId: "getBillingBreakdown",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, billingBreakdownWithTenantQuerySchema.parse);
  return billingBreakdownResponseSchema.parse(
    await withTenant(getDatabase(event), query.tenant_id, tx => loadBillingBreakdown(tx, query)),
  );
});
