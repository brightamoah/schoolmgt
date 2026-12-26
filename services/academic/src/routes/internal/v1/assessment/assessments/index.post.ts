import type { AssessmentSummary } from "@athena/contracts";
import { assessmentResponseSchema, createAssessmentWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { assessmentActorFrom, createAssessment } from "../../../../../utils/assessment";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Create an assessment",
    description: "Adds a test, exercise or exam for a class and subject in a term, filed under one of the class's components.",
    operationId: "createAssessment",
    responses: {
      200: { description: "Assessment" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "CLASS_NOT_FOUND, PERIOD_NOT_FOUND or COURSE_NOT_FOUND" },
      409: { description: "YEAR_CLOSED, CLASS_ARCHIVED or RESULTS_PUBLISHED" },
      422: { description: "NO_COMPONENTS, COMPONENT_NOT_FOR_CLASS, PERIOD_NOT_IN_CLASS_YEAR or DATE_OUTSIDE_PERIOD" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AssessmentSummary }> => {
  const input = await readValidatedBody(event, createAssessmentWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const created = await withTenant(db, input.tenant_id, tx =>
    createAssessment(tx, input.tenant_id, input, assessmentActorFrom(input)));
  return assessmentResponseSchema.parse({ data: created });
});
