import { customRoleResponseSchema, saveCustomRoleRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "roles.manage");
  const input = await readValidatedBody(event, saveCustomRoleRequestSchema.parse);

  const result = await callService(
    event,
    "IDENTITY",
    "/internal/v1/people/roles",
    {
      method: "POST",
      body: { ...input, tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => customRoleResponseSchema.parse(payload),
  );

  return result;
});
