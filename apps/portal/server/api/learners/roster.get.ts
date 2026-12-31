import { classRosterRequestQuerySchema, classRosterResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Get class learner roster",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const query = await getValidatedQuery(event, classRosterRequestQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "roster", query },
    payload => classRosterResponseSchema.parse(payload),
  );
});
