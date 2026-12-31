import { memberParamsSchema, memberResponseSchema, setMemberRolesRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Update a member's roles",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const { user_id: userId } = await getValidatedRouterParams(event, memberParamsSchema.parse);
  const input = await readValidatedBody(event, setMemberRolesRequestSchema.parse);

  const result = await callService(
    event,
    "IDENTITY",
    `/internal/v1/people/members/${userId}/roles`,
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => memberResponseSchema.parse(payload),
  );

  forgetUserSessionChecks(userId);

  return result;
});
