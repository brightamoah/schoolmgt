import { revokeSessionParamsSchema, revokeSessionsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Revoke a session",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const { id } = await getValidatedRouterParams(event, revokeSessionParamsSchema.parse);
  await enforceRateLimit(event, "revoke-sessions", session.user.id);

  const result = await callService(
    event,
    "IDENTITY",
    "/internal/v1/account/sessions/revoke",
    {
      method: "POST",
      body: { tenant_id: session.tenant.id, session_id: session.sessionId, target_session_id: id },
    },
    payload => revokeSessionsResponseSchema.parse(payload),
  );

  forgetSessionCheck(id);
  return result;
});
