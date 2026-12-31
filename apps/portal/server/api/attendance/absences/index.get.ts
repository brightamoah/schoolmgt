import { absenceListQuerySchema, absenceListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Attendance"],
    summary: "List absence notices",
  },
});

/** Teachers see requests of the classes they teach. */
export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: false });
  const query = await getValidatedQuery(event, absenceListQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "absences",
      query: {
        ...query,
        ...actor,
      },
    },
    payload => absenceListResponseSchema.parse(payload),
  );
});
