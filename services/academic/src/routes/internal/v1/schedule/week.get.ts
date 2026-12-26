import { scheduleWeekResponseSchema, scheduleWeekWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { loadScheduleWeek } from "../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Lessons and activities of one week",
    operationId: "getScheduleWeek",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, scheduleWeekWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadScheduleWeek(tx, query.tenant_id, { ...query, drafts: query.drafts === "1" }));
  return scheduleWeekResponseSchema.parse({ data });
});
