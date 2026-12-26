import { reportRemarksResponseSchema, saveReportRemarksRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const input = await readValidatedBody(event, saveReportRemarksRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: "reports/remarks",
      body: {
        ...input,
        ...actor,
      },
    },
    payload => reportRemarksResponseSchema.parse(payload),
  );
});
