import { startTwoFactorRequestSchema, startTwoFactorResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Start two-factor setup",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const input = await readValidatedBody(event, startTwoFactorRequestSchema.parse);
  await enforceRateLimit(event, "two-factor-settings", session.user.id);
  const tenant = await resolveTenant(event);

  return identityRequest(
    event,
    session,
    {
      method: "POST",
      path: "account/two-factor/start",
      body: { ...input, issuer: tenant.name },
    },
    payload => startTwoFactorResponseSchema.parse(payload),
  );
});
