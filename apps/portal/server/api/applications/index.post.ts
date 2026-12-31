import { applicationReceiptResponseSchema, staffApplicationRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Record an admission application",
  },
});

/** Staff add an application that arrived on paper. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "admissions.manage");
  const input = await readValidatedBody(event, staffApplicationRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  const { data } = await admissionsRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "applications",
      body: {
        ...input,
        institution_code: institution.code,
        today: schoolToday(institution),
        actor_user_id: session.user.id,
      },
    },
    payload => applicationReceiptResponseSchema.parse(payload),
  );

  await mailApplicant(event, {
    school: institution.name,
    to: input.guardian.email,
    recipient: input.guardian.first_name,
    learner: `${input.first_name} ${input.last_name}`,
    reference: data.reference,
    token: data.token,
  });
  // The private link belongs to the family.
  return {
    data: { reference: data.reference },
  };
});
