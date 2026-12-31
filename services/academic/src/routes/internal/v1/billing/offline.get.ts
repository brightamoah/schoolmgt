import { feesOfflineWithTenantQuerySchema, feesPackPageResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { loadFeesPage } from "../../../../utils/feesPack";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "What a device keeps to receive payments offline",
    description: "What current learners owe and have as credit, a page at a time.",
    operationId: "getFeesPack",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, feesOfflineWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx => loadFeesPage(tx, query));
  return feesPackPageResponseSchema.parse({ data });
});
