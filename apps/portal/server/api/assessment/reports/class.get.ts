import { classReportCardsResponseSchema, classResultsQuerySchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

/** Every report card of a class for one term: what the print page shows. */
export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: false });
  const query = await getValidatedQuery(event, classResultsQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);

  const { data } = await assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "reports/class",
      query: {
        ...actor,
        ...query,
        today: schoolToday(institution),
      },
    },
    payload => classReportCardsResponseSchema.parse(payload),
  );
  return {
    data: { ...data, institution },
  };
});
