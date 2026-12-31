import { memberParamsSchema, memberResponseSchema, updateMemberRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Update a staff member",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const { user_id: userId } = await getValidatedRouterParams(event, memberParamsSchema.parse);
  const input = await readValidatedBody(event, updateMemberRequestSchema.parse);

  const result = await callService(
    event,
    "IDENTITY",
    `/internal/v1/people/members/${encodeURIComponent(userId)}`,
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => memberResponseSchema.parse(payload),
  );

  // A role change or disable applies on this isolate now, not after the session-check cache window.
  forgetUserSessionChecks(userId);

  if (input.status) setToast(event, input.status);
  return result;
});
