import { activityResponseSchema, activityWithTenantInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { saveActivity } from "../../../../../utils/schedule";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Add an activity",
    operationId: "createActivity",
    responses: {
      200: { description: "Success" },
      404: { description: "CLASS_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, activityWithTenantInputSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    saveActivity(tx, input.tenant_id, input));
  return activityResponseSchema.parse({ data });
});
