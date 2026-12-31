import { customRoleResponseSchema, saveCustomRoleRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Create a custom role",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "roles.manage");
  await requireEverySchool(event, session.tenant.id);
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
