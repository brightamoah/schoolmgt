import { idParamsSchema, intakeResponseSchema, saveIntakeRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "Update an admission intake",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "admissions.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveIntakeRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return admissionsRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `intakes/${encodeId(id)}`,
      body: input,
    },
    payload => intakeResponseSchema.parse(payload),
  );
});
