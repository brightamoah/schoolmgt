import { builtInRoleParamsSchema, okResponseSchema, saveBuiltInRoleRequestSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "roles.manage");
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
