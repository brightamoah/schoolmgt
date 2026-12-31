import { assessmentSetupResponseSchema, setLevelSchemeRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Assign grading schemes to levels",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "assessment.manage");
  const input = await readValidatedBody(event, setLevelSchemeRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: "level-schemes", body: input },
    payload => assessmentSetupResponseSchema.parse(payload),
  );
});
