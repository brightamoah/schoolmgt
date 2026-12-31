import { publishedResultsResponseSchema, publishResultsRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Publish term results",
  },
});

export default defineHandler(async (event) => {
  await requirePermission(event, "assessment.manage");
  const { session, actor } = await requireAssessmentActor(event, { write: true });
  const input = await readValidatedBody(event, publishResultsRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  assertOwnChange(input.change, session.user.id);

  const { data, repeated } = await assessmentRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "results/publish",
      body: {
        ...input,
        ...actor,
      },
    },
    payload => publishedResultsResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  return { data };
});
