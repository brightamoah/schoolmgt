import { activityResponseSchema, activityWithTenantInputSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { saveActivity } from "../../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Change an activity",
    operationId: "updateActivity",
    responses: {
      200: { description: "Success" },
      404: { description: "ACTIVITY_NOT_FOUND or CLASS_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, activityWithTenantInputSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    saveActivity(tx, input.tenant_id, input, id));
  return activityResponseSchema.parse({ data });
});
