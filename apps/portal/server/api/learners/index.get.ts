import { learnerListRequestQuerySchema, learnerListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "List learners",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.view");
  const query = await getValidatedQuery(event, learnerListRequestQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "learners", query },
    payload => learnerListResponseSchema.parse(payload),
  );
});
