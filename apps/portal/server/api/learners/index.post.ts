import { createLearnerRequestSchema, learnerResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Create a learner",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, createLearnerRequestSchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  const result = await studentRequest(
    event,
    session.tenant.id,
    // The school code comes from the tenant service, never the browser.
    {
      method: "POST",
      path: "learners",
      body: { ...input, institution_code: institution.code },
    },
    payload => learnerResponseSchema.parse(payload),
  );
  setToast(event, "", {
    params: { number: result.data.admission_number },
  });
  return result;
});
