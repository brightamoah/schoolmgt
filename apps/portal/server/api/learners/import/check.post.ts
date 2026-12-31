import { checkLearnerImportRequestSchema, learnerImportCheckResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Validate a learner import file",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, checkLearnerImportRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  setToast(event, null);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "learners/import/check", body: input },
    payload => learnerImportCheckResponseSchema.parse(payload),
  );
});
