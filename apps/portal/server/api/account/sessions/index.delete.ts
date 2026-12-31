import { revokeSessionsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Revoke all other sessions",
  },
});

/** Signs out every other session of the user in this institution. */
export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  await enforceRateLimit(event, "revoke-sessions", session.user.id);

  const result = await callService(
    event,
    "IDENTITY",
    "/internal/v1/account/sessions/revoke-others",
    {
      method: "POST",
      body: { tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => revokeSessionsResponseSchema.parse(payload),
  );
  setToast(event, "others", {
    params: { count: result.revoked },
  });
  return result;
});
