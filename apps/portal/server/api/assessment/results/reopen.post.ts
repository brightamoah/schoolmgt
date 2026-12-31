import { classResultsResponseSchema, publishResultsRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Reopen published term results",
  },
});

export default defineHandler(async (event) => {
  await requirePermission(event, "assessment.manage");
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const input = await readValidatedBody(event, publishResultsRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "results/reopen",
      body: {
        ...input,
        ...actor,
      },
    },
    payload => classResultsResponseSchema.parse(payload),
  );
});
