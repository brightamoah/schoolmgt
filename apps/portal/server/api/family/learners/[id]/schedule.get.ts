import { familyScheduleQuerySchema, idParamsSchema, scheduleWeekResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "Get learner weekly schedule",
  },
});

/** One learner's week. academic-service checks the family link again. */
export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { date } = await getValidatedQuery(event, familyScheduleQuerySchema.parse);
  const tenantId = session.tenant.id;
  const institution = await requireFamilyInstitution(event, tenantId, session.user.id, id);

  const { data } = await studentRequest(
    event,
    tenantId,
    {
      method: "GET",
      path: `family/learners/${encodeId(id)}/schedule`,
      query: { user_id: session.user.id, institution_id: institution.id, date },
    },
    payload => scheduleWeekResponseSchema.parse(payload),
  );
  return {
    data: await withTeachers(event, tenantId, data),
  };
});
