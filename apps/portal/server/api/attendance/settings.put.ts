import { attendanceSettingsResponseSchema, updateAttendanceSettingsRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Attendance"],
    summary: "Update attendance settings",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "attendance.manage");
  const input = await readValidatedBody(event, updateAttendanceSettingsRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return attendanceRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: "settings", body: input },
    payload => attendanceSettingsResponseSchema.parse(payload),
  );
});
