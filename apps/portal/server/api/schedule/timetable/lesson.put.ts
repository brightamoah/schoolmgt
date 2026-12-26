import { setLessonRequestSchema, setLessonResponseSchema } from "@athena/contracts";
import { createError, defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const input = await readValidatedBody(event, setLessonRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  if (input.teacher_user_id && (await memberNames(event, session.tenant.id, [input.teacher_user_id])).length === 0) {
    throw createError({
      status: 404,
      statusText: "MEMBER_NOT_FOUND",
      message: "This person is not a member of the institution.",
    });
  }
  if (!input.course_id) setToast(event, "removed", { kind: "deleted" });

  return scheduleRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: "timetable/lesson", body: input },
    payload => setLessonResponseSchema.parse(payload),
  );
});
