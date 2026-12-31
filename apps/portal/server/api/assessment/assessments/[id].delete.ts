import { assessmentScopeQuerySchema, idParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Delete an assessment",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, assessmentScopeQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "DELETE",
      path: `assessments/${encodeId(id)}`,
      query: {
        ...actor,
        ...query,
      },
    },
    payload => okResponseSchema.parse(payload),
  );
});
