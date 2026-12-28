import { billingOverviewResponseSchema, billingSummaryWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadBillingOverview } from "../../../../utils/billing";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Everything the fees overview shows",
    operationId: "getBillingOverview",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, billingSummaryWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx => loadBillingOverview(tx, query.tenant_id, query));
  return billingOverviewResponseSchema.parse({ data });
});
