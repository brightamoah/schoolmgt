import type { OkResponse } from "@athena/contracts";
import { assessmentScopeWithTenantQuerySchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { assessmentActorFrom, removeAssessment } from "../../../../../../utils/assessment";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Delete an assessment",
    description: "Deletes an assessment that has no marks yet.",
    operationId: "deleteAssessment",
    responses: {
      200: { description: "Deleted" },
      404: { description: "ASSESSMENT_NOT_FOUND" },
      409: { description: "ASSESSMENT_HAS_MARKS or RESULTS_PUBLISHED" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, assessmentScopeWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  await withTenant(db, query.tenant_id, tx =>
    removeAssessment(tx, query.tenant_id, id, query.institution_id, assessmentActorFrom(query)));
  return { ok: true };
});
