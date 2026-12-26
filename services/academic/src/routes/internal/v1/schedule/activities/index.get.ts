import { activityListResponseSchema, activityListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listActivities } from "../../../../../queries/scheduling/activities";
import { getDatabase } from "../../../../../utils/db";
import { toActivity } from "../../../../../utils/schedule";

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
  const rows = await withTenant(getDatabase(event), query.tenant_id, tx =>
    listActivities(tx, query.tenant_id, query.institution_id, query));
  return activityListResponseSchema.parse({
    data: rows.map(toActivity),
  });
});
