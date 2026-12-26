import { familyScheduleWithTenantQuerySchema, idParamsSchema, scheduleWeekResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { getDatabase } from "../../../../../../../utils/db";
import { loadFamilyWeek } from "../../../../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Published lessons and public activities of one learner",
    operationId: "getFamilySchedule",
    responses: {
      200: { description: "Success" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, familyScheduleWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadFamilyWeek(tx, id, query));
  return scheduleWeekResponseSchema.parse({ data });
});
