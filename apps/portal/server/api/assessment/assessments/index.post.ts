import { assessmentResponseSchema, createAssessmentRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const input = await readValidatedBody(event, createAssessmentRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "assessments",
      body: {
        ...input,
        ...actor,
      },
    },
    payload => assessmentResponseSchema.parse(payload),
  );
});
