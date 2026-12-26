import { idParamsSchema, markSheetResponseSchema, saveMarkSheetRequestSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveMarkSheetRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  if (input.publish) setToast(event, "published");

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `assessments/${encodeId(id)}/sheet`,
      body: {
        ...input,
        ...actor,
      },
    },
    payload => markSheetResponseSchema.parse(payload),
  );
});
