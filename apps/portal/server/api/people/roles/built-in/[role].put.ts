import { builtInRoleParamsSchema, okResponseSchema, saveBuiltInRoleRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Update built-in role permissions",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "roles.manage");
  await requireEverySchool(event, session.tenant.id);
  const { role } = await getValidatedRouterParams(event, builtInRoleParamsSchema.parse);
  const input = await readValidatedBody(event, saveBuiltInRoleRequestSchema.parse);

  const result = await callService(
    event,
    "IDENTITY",
    `/internal/v1/people/roles/built-in/${role}`,
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => okResponseSchema.parse(payload),
  );

  // People who hold this role get their new access on this isolate now.
  forgetAllSessionChecks();

  if (input.permissions === null) setToast(event, "restored");
  return result;
});
