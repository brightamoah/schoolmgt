import { assessmentSetupResponseSchema, idParamsSchema, updateGradingSchemeRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Update a grading scheme",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "assessment.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateGradingSchemeRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `schemes/${encodeId(id)}`,
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => assessmentSetupResponseSchema.parse(payload),
  );
});
