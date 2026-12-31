import { absenceRequestResponseSchema, idParamsSchema, requestAbsenceRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "Submit a learner absence notice",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, requestAbsenceRequestSchema.parse);
  await enforceRateLimit(event, "absence-request", session.user.id);
  const institution = await requireFamilyInstitution(event, session.tenant.id, session.user.id, id);

  return familyAbsenceRequest(
    event,
    session,
    id,
    {
      method: "POST",
      body: {
        ...input,
        today: schoolToday(institution),
      },
    },
    payload => absenceRequestResponseSchema.parse(payload),
  );
});
