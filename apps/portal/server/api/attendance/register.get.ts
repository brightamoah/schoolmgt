import { classRegisterResponseSchema, registerQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Attendance"],
    summary: "Get class attendance register",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: false });
  const query = await getValidatedQuery(event, registerQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);
  const today = schoolToday(institution);

  return attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "register",
      query: {
        ...actor,
        ...query,
        date: query.date ?? today,
        today,
      },
    },
    payload => classRegisterResponseSchema.parse(payload),
  );
});
