import { idParamsSchema, savedMarkSheetResponseSchema, saveMarkSheetRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Save assessment marks",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveMarkSheetRequestSchema.parse);
  assertOwnChange(input.change, session.user.id);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  if (input.publish) setToast(event, "published");

  const { data, repeated } = await assessmentRequest(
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
    payload => savedMarkSheetResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  return { data };
});
