import { setLessonsRequestSchema, setLessonsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { createError, defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Save a timetable lesson slot",
  },
});

/** Fills, changes or empties lessons of one class: all are saved or none. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const input = await readValidatedBody(event, setLessonsRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const teacherIds = [
    ...new Set(input.lessons.flatMap(lesson => lesson.teacher_user_id ?? [])),
  ];
  if (teacherIds.length > 0 && (await memberNames(event, session.tenant.id, teacherIds)).length < teacherIds.length) {
    throw createError({
      status: 404,
      statusText: "MEMBER_NOT_FOUND",
      message: "This person is not a member of the institution.",
    });
  }

  const result = await scheduleRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: "timetable/lesson", body: input },
    payload => setLessonsResponseSchema.parse(payload),
  );
  if (result.data.length === 0) setToast(event, "removed", { kind: "deleted" });
  return result;
});
