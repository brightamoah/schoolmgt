import { activityListResponseSchema, activityListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { loadActivities } from "../../../../../utils/holidays";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Activities between two dates",
    operationId: "listActivities",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, activityListWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadActivities(tx, query.tenant_id, query.institution_id, query));
  return activityListResponseSchema.parse({ data });
});
