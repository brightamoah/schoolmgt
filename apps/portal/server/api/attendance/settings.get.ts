import { attendanceSettingsQuerySchema, attendanceSettingsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Attendance"],
    summary: "Get attendance settings",
  },
});

export default defineHandler(async (event) => {
  const { session } = await requireAttendanceActor(event, { write: false });
  const query = await getValidatedQuery(event, attendanceSettingsQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return attendanceRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "settings", query },
    payload => attendanceSettingsResponseSchema.parse(payload),
  );
});
