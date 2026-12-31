import { reportRemarksResponseSchema, saveReportRemarksRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Save term report remarks",
  },
});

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
