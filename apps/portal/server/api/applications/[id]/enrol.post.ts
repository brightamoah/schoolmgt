import { applicationResponseSchema, enrolApplicationRequestSchema, idParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Enrol an admitted applicant",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "admissions.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, enrolApplicationRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  return admissionsRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: `applications/${encodeId(id)}/enrol`,
      body: {
        ...input,
        actor_user_id: session.user.id,
        institution_code: institution.code,
        today: schoolToday(institution),
      },
    },
    payload => applicationResponseSchema.parse(payload),
  );
});
