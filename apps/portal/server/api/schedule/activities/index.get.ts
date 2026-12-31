import { activityListQuerySchema, activityListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "List school activities",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const query = await getValidatedQuery(event, activityListQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);

  return scheduleRequest(
    event,
    session.tenant.id,
    { method: "GET", path: "activities", query },
    payload => activityListResponseSchema.parse(payload),
  );
});
