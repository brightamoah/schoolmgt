import { classRegisterResponseSchema, saveRegisterRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: true });
  const input = await readValidatedBody(event, saveRegisterRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);
  if (input.submit) setToast(event, "submitted");

  return attendanceRequest(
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
    payload => classRegisterResponseSchema.parse(payload),
  );
});
