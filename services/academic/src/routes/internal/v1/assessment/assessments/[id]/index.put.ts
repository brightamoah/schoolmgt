import type { AssessmentSummary } from "@athena/contracts";
import { assessmentResponseSchema, idParamsSchema, updateAssessmentWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { assessmentActorFrom, editAssessment } from "../../../../../../utils/assessment";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Edit an assessment",
    description: "Changes the title, component, maximum or date. The maximum cannot drop below a score already entered.",
    operationId: "updateAssessment",
    responses: {
      200: { description: "Assessment" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "ASSESSMENT_NOT_FOUND" },
      409: { description: "YEAR_CLOSED or RESULTS_PUBLISHED" },
      422: { description: "MAX_BELOW_SCORES, COMPONENT_NOT_FOR_CLASS or DATE_OUTSIDE_PERIOD" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSummary }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateAssessmentWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const updated = await withTenant(db, input.tenant_id, tx =>
    editAssessment(tx, input.tenant_id, id, input, assessmentActorFrom(input)));
  return assessmentResponseSchema.parse({ data: updated });
});
