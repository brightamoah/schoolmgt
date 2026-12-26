import type { MarkSheet } from "@athena/contracts";
import { assessmentScopeWithTenantQuerySchema, idParamsSchema, markSheetResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { assessmentActorFrom, loadMarkSheet } from "../../../../../../utils/assessment";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Mark sheet",
    description: "The learners of an assessment with their scores or flags, whether the actor may change them, and the correction history.",
    operationId: "getMarkSheet",
    responses: {
      200: { description: "Mark sheet" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "ASSESSMENT_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: MarkSheet }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, assessmentScopeWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const sheet = await withTenant(db, query.tenant_id, tx =>
    loadMarkSheet(tx, query.tenant_id, id, query.institution_id, assessmentActorFrom(query)));
  return markSheetResponseSchema.parse({ data: sheet });
});
