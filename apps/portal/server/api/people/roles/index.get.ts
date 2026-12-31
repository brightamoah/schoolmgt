import { roleCatalogueResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "List roles and permissions",
  },
});

/** Built-in and custom roles. Identity re-checks the actor's permissions. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.view");
  const query = new URLSearchParams({ tenant_id: session.tenant.id, session_id: session.sessionId });

  return callService(
    event,
    "IDENTITY",
    `/internal/v1/people/roles?${query}`,
    { method: "GET" },
    payload => roleCatalogueResponseSchema.parse(payload),
  );
});
