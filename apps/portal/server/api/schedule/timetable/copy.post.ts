import { copyTimetableRequestSchema, copyTimetableResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Copy timetable from another term",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const input = await readValidatedBody(event, copyTimetableRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const result = await scheduleRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "timetable/copy", body: input },
    payload => copyTimetableResponseSchema.parse(payload),
  );
  setToast(event, "", {
    params: { count: result.data.copied },
  });
  return result;
});
