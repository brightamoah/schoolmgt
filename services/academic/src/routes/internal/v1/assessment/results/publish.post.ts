import { publishedResultsResponseSchema, publishResultsWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { assessmentActorFrom } from "../../../../../utils/assessment";
import { loadClassResults, publishClassResults } from "../../../../../utils/assessmentResults";
import { isRepeated } from "../../../../../utils/changes";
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

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, publishResultsWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const key = {
    institutionId: input.institution_id,
    classGroupId: input.class_group_id,
    academicPeriodId: input.academic_period_id,
  };
  const actor = assessmentActorFrom(input);
  const result = await withTenant(db, input.tenant_id, async tx =>
    await isRepeated(tx, input.tenant_id, "results", input, `${key.classGroupId}:${key.academicPeriodId}`)
      ? { data: await loadClassResults(tx, input.tenant_id, key, actor), repeated: true }
      : { data: await publishClassResults(tx, input.tenant_id, key, actor), repeated: false });
  return publishedResultsResponseSchema.parse(result);
});
