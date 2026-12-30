import { idParamsSchema, savedMarkSheetResponseSchema, saveMarkSheetWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { assessmentActorFrom, loadMarkSheet, saveMarkSheet } from "../../../../../../utils/assessment";
import { claimChange } from "../../../../../../utils/changes";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Save marks",
    description:
      "Saves the marks of one assessment in one transaction. The client sends the version it loaded; publishing needs a score or flag for every learner; changing a published mark needs correction_reason and is kept as a correction. A device sends `change`: the same change twice is saved once.",
    operationId: "saveMarkSheet",
    responses: {
      200: { description: "Saved mark sheet" },
      403: { description: "NOT_CLASS_TEACHER" },
      404: { description: "ASSESSMENT_NOT_FOUND" },
      409: { description: "MARKS_CHANGED, RESULTS_PUBLISHED, YEAR_CLOSED, CLASS_ARCHIVED or CHANGE_ID_USED" },
      422: {
        description: "INVALID_MARK, LEARNER_NOT_IN_CLASS, MARKS_INCOMPLETE, CORRECTION_REASON_REQUIRED or MARK_REMOVAL_NOT_ALLOWED",
      },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveMarkSheetWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const result = await withTenant(db, input.tenant_id, async (tx) => {
    const actor = assessmentActorFrom(input);
    if (input.change && !await claimChange(tx, input.tenant_id, "mark_sheet", input.change, { userId: actor.userId, target: id })) {
      return {
        data: await loadMarkSheet(tx, input.tenant_id, id, input.institution_id, actor),
        repeated: true,
      };
    }
    const sheet = await saveMarkSheet(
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
      actor,
    );
    return { data: sheet, repeated: false };
  });
  return savedMarkSheetResponseSchema.parse(result);
});
