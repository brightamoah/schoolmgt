import { customRoleResponseSchema, idParamsSchema, saveCustomRoleRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Update a custom role",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "roles.manage");
  await requireEverySchool(event, session.tenant.id);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, saveCustomRoleRequestSchema.parse);

  const result = await callService(
    event,
    "IDENTITY",
    `/internal/v1/people/roles/${id}`,
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => customRoleResponseSchema.parse(payload),
  );

  // People who hold this role get their new access on this isolate now.
  forgetAllSessionChecks();

  return result;
});
