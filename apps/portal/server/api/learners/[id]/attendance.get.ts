import { idParamsSchema, learnerAttendanceQuerySchema, learnerAttendanceResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, learnerAttendanceQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);

  return attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: `learners/${encodeId(id)}`,
      query: {
        ...query,
        today: schoolToday(institution),
      },
    },
    payload => learnerAttendanceResponseSchema.parse(payload),
  );
});
