import { createLearnerRequestSchema, savedLearnerResponseSchema } from "@athena/contracts";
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
  assertOwnChange(input.change, session.user.id);
  const institution = await requireInstitution(event, session.tenant.id, input.institution_id);

  const { data, repeated } = await studentRequest(
    event,
    session.tenant.id,
    // The school code comes from the tenant service, never the browser.
    {
      method: "POST",
      path: "learners",
      body: { ...input, institution_code: institution.code, actor_user_id: session.user.id },
    },
    payload => savedLearnerResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  setToast(event, "", {
    params: { number: data.admission_number },
  });
  return { data };
});
