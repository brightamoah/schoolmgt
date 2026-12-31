import { classResultsQuerySchema, classResultsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "List term results",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: false });
  const query = await getValidatedQuery(event, classResultsQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "results",
      query: {
        ...actor,
        ...query,
      },
    },
    payload => classResultsResponseSchema.parse(payload),
  );
});
