import { assessmentResponseSchema, idParamsSchema, updateAssessmentRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Update an assessment",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateAssessmentRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `assessments/${encodeId(id)}`,
      body: {
        ...input,
        ...actor,
      },
    },
    payload => assessmentResponseSchema.parse(payload),
  );
});
