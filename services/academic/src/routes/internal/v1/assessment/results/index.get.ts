import type { ClassResults } from "@athena/contracts";
import { classResultsResponseSchema, classResultsWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { assessmentActorFrom } from "../../../../../utils/assessment";
import { loadClassResults } from "../../../../../utils/assessmentResults";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Class term results",
    description: "Every learner's subject totals, grades and (when shown) positions for one class and term, with subject averages. Draft results are computed from current marks; published ones are frozen.",
    operationId: "getClassResults",
    responses: {
      200: { description: "Class results" },
      403: { description: "NOT_CLASS_TEACHER or PUBLISH_FORBIDDEN" },
      404: { description: "CLASS_NOT_FOUND or PERIOD_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassResults }> => {
  const query = await getValidatedQuery(event, classResultsWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const results = await withTenant(db, query.tenant_id, tx =>
    loadClassResults(
      tx,
      query.tenant_id,
      { institutionId: query.institution_id, classGroupId: query.class_group_id, academicPeriodId: query.academic_period_id },
      assessmentActorFrom(query),
    ));
  return classResultsResponseSchema.parse({ data: results });
});
