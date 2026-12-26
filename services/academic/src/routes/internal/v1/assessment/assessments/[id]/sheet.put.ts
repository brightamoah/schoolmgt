import type { MarkSheet } from "@athena/contracts";
import { idParamsSchema, markSheetResponseSchema, saveMarkSheetWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { assessmentActorFrom, saveMarkSheet } from "../../../../../../utils/assessment";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Save marks",
    description:
      "Saves the marks of one assessment in one transaction. The client sends the version it loaded; publishing needs a score or flag for every learner; changing a published mark needs correction_reason and is kept as a correction.",
    operationId: "saveMarkSheet",
    responses: {
      200: { description: "Saved mark sheet" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "ASSESSMENT_NOT_FOUND" },
      409: { description: "MARKS_CHANGED, RESULTS_PUBLISHED, YEAR_CLOSED or CLASS_ARCHIVED" },
      422: {
        description: "INVALID_MARK, LEARNER_NOT_IN_CLASS, MARKS_INCOMPLETE, CORRECTION_REASON_REQUIRED or MARK_REMOVAL_NOT_ALLOWED",
      },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: MarkSheet }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveMarkSheetWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const sheet = await withTenant(db, input.tenant_id, tx =>
    saveMarkSheet(
      tx,
      input.tenant_id,
      id,
      {
        institutionId: input.institution_id,
        version: input.version,
        publish: input.publish,
        correctionReason: input.correction_reason,
        marks: input.marks,
      },
      assessmentActorFrom(input),
    ));
  return markSheetResponseSchema.parse({ data: sheet });
});
