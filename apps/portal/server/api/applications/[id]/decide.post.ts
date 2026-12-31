import { decideApplicationRequestSchema, decidedApplicationResponseSchema, idParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Record an admission decision",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "admissions.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, decideApplicationRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  const { data } = await admissionsRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: `applications/${encodeId(id)}/decide`,
      body: {
        ...input,
        actor_user_id: session.user.id,
        today: schoolToday(institution),
      },
    },
    payload => decidedApplicationResponseSchema.parse(payload),
  );

  const { application, token } = data;
  await mailApplicant(event, {
    school: institution.name,
    to: application.guardian_email,
    recipient: application.guardian_name,
    learner: `${application.first_name} ${application.last_name}`,
    reference: application.reference,
    token,
    status: application.status,
    message: input.message,
  });
  // The private link is for the family's email only.
  return { data: application };
});
