import { requestListQuerySchema, staffRequestListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "List requests",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  const query = await getValidatedQuery(event, requestListQuerySchema.parse);
  await requireInstitution(event, session.tenant.id, query.institution_id);
  return identityRequest(event, session, { method: "GET", path: "requests", query }, payload => staffRequestListResponseSchema.parse(payload));
});
