import { savedRegisterResponseSchema, saveRegisterRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Attendance"],
    summary: "Save class attendance register",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: true });
  const input = await readValidatedBody(event, saveRegisterRequestSchema.parse);
  assertOwnChange(input.change, session.user.id);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);
  if (input.submit) setToast(event, "submitted");

  const { data, notices, repeated } = await attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: "register",
      body: {
        ...input,
        ...actor,
        today: schoolToday(institution),
      },
    },
    payload => savedRegisterResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  sendNoticesLater(event, institution.name, notices.map(notice => ({
    to: notice.email,
    name: notice.name,
    subject: `${notice.learner_name} is absent today`,
    heading: `${notice.learner_name} was marked absent`,
    message: `${notice.learner_name} was marked absent on ${formatDay(data.date, "en")}. If you know why, please tell the school on the family page.`,
    actionLabel: "Explain the absence",
    path: "/family?tab=attendance",
  })));
  return { data };
});
