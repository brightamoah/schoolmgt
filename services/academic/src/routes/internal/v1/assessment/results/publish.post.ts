import type { ClassResults } from "@athena/contracts";
import { classResultsResponseSchema, publishResultsWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { assessmentActorFrom } from "../../../../../utils/assessment";
import { publishClassResults } from "../../../../../utils/assessmentResults";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Publish class results",
    description: "Freezes the class's results for the term and shows them on report cards.",
    operationId: "publishClassResults",
    responses: {
      200: { description: "Class results" },
      403: { description: "NOT_CLASS_TEACHER or PUBLISH_FORBIDDEN" },
      404: { description: "CLASS_NOT_FOUND or PERIOD_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassResults }> => {
  const input = await readValidatedBody(event, publishResultsWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const results = await withTenant(db, input.tenant_id, tx =>
    publishClassResults(
      tx,
      input.tenant_id,
      { institutionId: input.institution_id, classGroupId: input.class_group_id, academicPeriodId: input.academic_period_id },
      assessmentActorFrom(input),
    ));
  return classResultsResponseSchema.parse({ data: results });
});
