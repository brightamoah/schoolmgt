import { createAssessmentRequestSchema, createdAssessmentResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const input = await readValidatedBody(event, createAssessmentRequestSchema.parse);
  assertOwnChange(input.change, session.user.id);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const { data, repeated } = await assessmentRequest(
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
    payload => createdAssessmentResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  return { data };
});
