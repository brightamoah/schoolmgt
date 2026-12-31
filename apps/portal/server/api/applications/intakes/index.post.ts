import { intakeResponseSchema, saveIntakeRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Create an admission intake",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "admissions.manage");
  const input = await readValidatedBody(event, saveIntakeRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return admissionsRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "intakes",
      body: input,
    },
    payload => intakeResponseSchema.parse(payload),
  );
});
