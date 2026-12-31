import { idParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Delete a custom role",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "roles.manage");
  await requireEverySchool(event, session.tenant.id);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = new URLSearchParams({ tenant_id: session.tenant.id, session_id: session.sessionId });

  const result = await callService(
    event,
    "IDENTITY",
    `/internal/v1/people/roles/${id}?${query}`,
    { method: "DELETE" },
    payload => okResponseSchema.parse(payload),
  );

  // The role is revoked from everyone who held it.
  forgetAllSessionChecks();

  return result;
});
