import { changePasswordRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Change password",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);

  const input = await readValidatedBody(
    event,
    changePasswordRequestSchema.parse,
  );

  await enforceRateLimit(event, "change-password", session.user.id);

  const result = await callService(
    event,
    "IDENTITY",
    "/internal/v1/auth/change-password",
    {
      method: "POST",
      body: { ...input, session_id: session.sessionId, tenant_id: session.tenant.id },
    },
    () => ({ ok: true as const }),
  );

  forgetSessionCheck(session.sessionId);
  return result;
});
