import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deleteActivity } from "../../../../../queries/scheduling/activities";
import { getDatabase } from "../../../../../utils/db";
import { scheduleErrors } from "../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["schedule"],
    summary: "Delete an activity",
    operationId: "deleteActivity",
    responses: {
      200: { description: "Success" },
      404: { description: "ACTIVITY_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, tenantScopeSchema.parse);
  const deleted = await withTenant(getDatabase(event), query.tenant_id, tx =>
    deleteActivity(tx, query.tenant_id, id));
  if (!deleted) throw scheduleErrors.activityNotFound();
  return okResponseSchema.parse({ ok: true });
});
