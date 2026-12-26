import { attendanceDayResponseSchema, dayQuerySchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: false });
  const query = await getValidatedQuery(event, dayQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);
  const today = schoolToday(institution);

  return attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "day",
      query: {
        ...actor,
        institution_id: query.institution_id,
        date: query.date ?? today,
        today,
      },
    },
    payload => attendanceDayResponseSchema.parse(payload),
  );
});
