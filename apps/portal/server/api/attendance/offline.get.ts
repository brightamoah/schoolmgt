import { attendanceOfflineQuerySchema, attendancePackResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Attendance"],
    summary: "Download offline attendance bundle",
  },
});

/** What a device keeps to take registers without internet: only the classes this person teaches. */
export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: true });
  const query = await getValidatedQuery(event, attendanceOfflineQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);

  return attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "offline",
      query: {
        ...actor,
        ...query,
        today: schoolToday(institution),
      },
    },
    payload => attendancePackResponseSchema.parse(payload),
  );
});
