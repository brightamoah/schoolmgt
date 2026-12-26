import { assessmentSetupResponseSchema, updateAssessmentSettingsRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "assessment.manage");
  const input = await readValidatedBody(event, updateAssessmentSettingsRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: "settings", body: input },
    payload => assessmentSetupResponseSchema.parse(payload),
  );
});
