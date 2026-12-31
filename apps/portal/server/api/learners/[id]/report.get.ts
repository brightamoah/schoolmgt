import { idParamsSchema, reportCardQuerySchema, reportCardResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Get learner academic report",
  },
});

/** The learner profile's summary: the latest published report card, never draft results. */
export default defineHandler(async (event) => {
  await requirePermission(event, "learners.view");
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
        published_only: true,
      },
    },
    payload => reportCardResponseSchema.parse(payload),
  );
});
