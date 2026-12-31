import { compareLearnerImportRequestSchema, learnerImportCompareResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Compare a learner import against existing records",
  },
});

/** What rows of a spreadsheet would change about learners who are already here. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, compareLearnerImportRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  setToast(event, null);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "learners/import/compare", body: input },
    payload => learnerImportCompareResponseSchema.parse(payload),
  );
});
