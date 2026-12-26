import { updateProfileRequestSchema, updateProfileResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const input = await readValidatedBody(event, updateProfileRequestSchema.parse);

  const result = await callService(
    event,
    "IDENTITY",
    "/internal/v1/account/profile",
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => updateProfileResponseSchema.parse(payload),
  );

  // Keep the name shown in the sidebar and menus in step with the saved profile.
  await replaceUserSession(event, {
    ...session,
    user: { ...session.user, name: result.data.name },
  });

  return result;
});
