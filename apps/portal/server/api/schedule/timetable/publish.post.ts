import { publishTimetableRequestSchema, publishTimetableResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Publish timetable",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const input = await readValidatedBody(event, publishTimetableRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  if (!input.published) setToast(event, "hidden");

  return scheduleRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "timetable/publish",
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => publishTimetableResponseSchema.parse(payload),
  );
});
