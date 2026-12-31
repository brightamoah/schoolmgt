import { bulkEnrolRequestSchema, classRosterResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Enrol multiple learners",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, bulkEnrolRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  setToast(event, "", {
    params: { count: input.learner_ids.length },
  });

  return studentRequest(
    event,
    session.tenant.id,
    { method: "POST", path: "enrolments/bulk", body: input },
    payload => classRosterResponseSchema.parse(payload),
  );
});
