import { applicationReceiptResponseSchema, intakeListResponseSchema, submitApplicationRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { createError, defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Submit a public admission application",
  },
});

/** Public: a family applies. The service checks the intake is open. */
export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  await enforceRateLimit(event, "apply");
  await requireHumanCheck(event, "application");
  const input = await readValidatedBody(event, submitApplicationRequestSchema.parse);

  const { data: intakes } = await admissionsRequest(
    event,
    tenant.id,
    { method: "GET", path: "intakes/open" },
    payload => intakeListResponseSchema.parse(payload),
  );
  const intake = intakes.find(item => item.id === input.intake_id);
  if (!intake) {
    throw createError({
      status: 409,
      statusText: "INTAKE_CLOSED",
      message: "This intake is not taking applications.",
    });
  }
  const institution = await requireInstitution(event, tenant.id, intake.institution_id);

  const receipt = await admissionsRequest(
    event,
    tenant.id,
    {
      method: "POST",
      path: "applications",
      body: {
        ...input,
        institution_id: institution.id,
        institution_code: institution.code,
        today: schoolToday(institution),
        actor_user_id: null,
      },
    },
    payload => applicationReceiptResponseSchema.parse(payload),
  );

  await mailApplicant(event, {
    school: institution.name,
    to: input.guardian.email,
    recipient: input.guardian.first_name,
    learner: `${input.first_name} ${input.last_name}`,
    reference: receipt.data.reference,
    token: receipt.data.token,
  });
  return receipt;
});
