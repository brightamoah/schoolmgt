import { changePasswordRequestSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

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
