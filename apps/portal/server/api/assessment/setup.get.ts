import { assessmentSetupResponseSchema, institutionIdQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Get assessment setup configuration",
  },
});

/** Read by everyone who works with assessments: teachers need the components to file work under. */
export default defineHandler(async (event) => {
  const { session } = await requireAssessmentActor(event, { write: false });
  const query = await getValidatedQuery(event, institutionIdQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "setup", query },
    payload => assessmentSetupResponseSchema.parse(payload),
  );
});
