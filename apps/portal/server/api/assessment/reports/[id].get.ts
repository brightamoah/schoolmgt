import { idParamsSchema, reportCardQuerySchema, reportCardResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Get learner term report",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: false });
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, reportCardQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: `reports/${encodeId(id)}`,
      query: {
        ...actor,
        ...query,
        today: schoolToday(institution),
      },
    },
    payload => reportCardResponseSchema.parse(payload),
  );
});
