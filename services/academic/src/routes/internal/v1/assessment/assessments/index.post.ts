import { createAssessmentWithTenantRequestSchema, createdAssessmentResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { assessmentActorFrom, createAssessment, loadAssessment } from "../../../../../utils/assessment";
import { claimChange } from "../../../../../utils/changes";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Create an assessment",
    description: "Adds a test, exercise or exam for a class and subject in a term, filed under one of the class's components. A device sends its own `id` and `change`: the same change twice is added once.",
    operationId: "createAssessment",
    responses: {
      200: { description: "Assessment" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "CLASS_NOT_FOUND, PERIOD_NOT_FOUND or COURSE_NOT_FOUND" },
      409: { description: "YEAR_CLOSED, CLASS_ARCHIVED, RESULTS_PUBLISHED or CHANGE_ID_USED" },
      422: { description: "NO_COMPONENTS, COMPONENT_NOT_FOR_CLASS, PERIOD_NOT_IN_CLASS_YEAR or DATE_OUTSIDE_PERIOD" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, createAssessmentWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const result = await withTenant(db, input.tenant_id, async (tx) => {
    const actor = assessmentActorFrom(input);
    if (input.change && !await claimChange(tx, input.tenant_id, "assessment", input.change, { userId: actor.userId, target: input.id! })) {
      return {
        data: await loadAssessment(tx, input.tenant_id, input.id!, input.institution_id, actor),
        repeated: true,
      };
    }
    return {
      data: await createAssessment(tx, input.tenant_id, input, actor),
      repeated: false,
    };
  });
  return createdAssessmentResponseSchema.parse(result);
});
