import type { AssessmentSummary } from "@athena/contracts";
import { assessmentListResponseSchema, assessmentListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { assessmentActorFrom, listAssessmentSummaries } from "../../../../../utils/assessment";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Assessments of a term",
    description: "Assessments of one term (only the actor's classes for teachers), optionally for one class or subject, with marking progress.",
    operationId: "listAssessments",
    responses: {
      200: { description: "Assessments" },
      404: { description: "PERIOD_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSummary[] }> => {
  const query = await getValidatedQuery(event, assessmentListWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const list = await withTenant(db, query.tenant_id, tx =>
    listAssessmentSummaries(tx, query.tenant_id, query, assessmentActorFrom(query)));
  return assessmentListResponseSchema.parse({ data: list });
});
