import { assessmentSetupResponseSchema, createGradingSchemeRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "assessment.manage");
  const input = await readValidatedBody(event, createGradingSchemeRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "schemes",
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => assessmentSetupResponseSchema.parse(payload),
  );
});
