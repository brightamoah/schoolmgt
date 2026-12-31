import { decideAbsenceRequestSchema, decidedAbsenceResponseSchema, idParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Attendance"],
    summary: "Review an absence notice",
  },
});

export default defineHandler(async (event) => {
  const { session, actor } = await requireAttendanceActor(event, { write: true });
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, decideAbsenceRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  const { data, notify } = await attendanceRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `absences/${encodeId(id)}`,
      body: {
        ...input,
        ...actor,
      },
    },
    payload => decidedAbsenceResponseSchema.parse(payload),
  );
  setToast(event, input.decision, {
    params: { name: data.learner_name },
  });

  if (notify) {
    const days = data.starts_on === data.ends_on
      ? formatDay(data.starts_on, "en")
      : `${formatDay(data.starts_on, "en")} to ${formatDay(data.ends_on, "en")}`;
    const outcome = input.decision === "approved"
      ? "was approved"
      : "was not approved";
    sendNoticesLater(event, institution.name, [
      {
        to: notify.email,
        name: notify.name,
        subject: `Absence request for ${data.learner_name}`,
        heading: `The absence request ${outcome}`,
        message: `The request for ${data.learner_name} (${days}) ${outcome}.${input.note
          ? `\n\n${input.note}`
          : ""}`,
        actionLabel: "Open the family page",
        path: `/family?learner=${data.learner_id}`,
      },
    ]);
  }
  return { data };
});
