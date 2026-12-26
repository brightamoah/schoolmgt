import { yearMoveOverviewResponseSchema, yearMoveQuerySchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const query = await getValidatedQuery(event, yearMoveQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);

  return studentRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "year-move",
      query: {
        ...query,
        today: schoolToday(institution),
      },
    },
    payload => yearMoveOverviewResponseSchema.parse(payload),
  );
});
