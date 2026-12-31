import { memberListQuerySchema, memberListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "List staff and members",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.view");
  const input = await getValidatedQuery(event, memberListQuerySchema.parse);

  const query = new URLSearchParams({
    tenant_id: session.tenant.id,
    session_id: session.sessionId,
    page: String(input.page),
    page_size: String(input.page_size),
    group: input.group,
  });
  if (input.search) query.set("search", input.search);
  if (input.status) query.set("status", input.status);

  return callService(
    event,
    "IDENTITY",
    `/internal/v1/people/members?${query}`,
    { method: "GET" },
    payload => memberListResponseSchema.parse(payload),
  );
});
